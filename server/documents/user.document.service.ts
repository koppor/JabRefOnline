import type {
  AddPersonInput,
  DocumentFilters,
  FieldValueInput,
  UserChangesCursorInput,
  UserDocumentsConnection,
} from '#graphql/resolver'
import { GraphQLError } from 'graphql'
import {
  ContributorRole,
  EntityType,
  type DocumentContributor,
  type Entity,
  type Journal,
  type JournalIssue,
  type UserDocument as PlainUserDocument,
  type Prisma,
  type PrismaClient,
  type User,
  type UserDocumentOtherField,
} from '../database'
import { unsecureHash } from '../utils/crypto'
import { inject, injectable } from './../tsyringe'

export type UserDocument = PlainUserDocument & {
  other?: UserDocumentOtherField[]
  journalIssue:
    | (JournalIssue & {
        journal: Journal | null
      })
    | null
  contributors: (DocumentContributor & {
    entity: Entity
  })[]
}

interface UserDocumentsAndPageInfo {
  documents: UserDocument[]
  hasNextPage: boolean
}

export type UserDocumentsResult = Omit<UserDocumentsConnection, 'edges'> & {
  edges: { node: UserDocument }[]
}

export type UserDocumentCreateInput = Omit<
  Prisma.UserDocumentCreateInput,
  'revisionHash' | 'contributors'
> & {
  authors?: AddPersonInput[]
  editors?: AddPersonInput[]
  translators?: AddPersonInput[]
}

export type UserDocumentUpdateInput = Omit<
  Prisma.UserDocumentUpdateInput,
  'contributors'
> & {
  authors?: AddPersonInput[]
  editors?: AddPersonInput[]
  translators?: AddPersonInput[]
}

/**
 * The error a change is refused with, if it is not based on the current revision of the document.
 * The client has to pull the changes, merge, and try again.
 */
export function revisionConflict(current: PlainUserDocument): GraphQLError {
  return new GraphQLError(
    'The document was changed in the meantime. Pull the changes and try again.',
    {
      extensions: {
        code: 'REVISION_CONFLICT',
        revision: {
          generation: current.revisionNumber,
          hash: current.revisionHash,
        },
      },
    },
  )
}

// Arbitrary, but fixed: identifies the lock serializing the changes of documents
const DOCUMENT_CHANGE_LOCK = 20221011

@injectable()
export class UserDocumentService {
  constructor(@inject('PrismaClient') private prisma: PrismaClient) {}

  /**
   * The moment of a change, which is the checkpoint of the sync protocol.
   * It is later than the moment of every other change: A client that pulled all changes up to some moment has to find every later change after that moment.
   * Thus, changes are serialized (otherwise a change could be committed "in the past" of a concurrent pull) and the clock of the database is used (and pushed forward if two changes happen in the same millisecond).
   */
  private async nextModificationDate(
    tx: Prisma.TransactionClient,
  ): Promise<Date> {
    // Serializes the changes of all users. Fine as long as changes are as short as they are.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${DOCUMENT_CHANGE_LOCK})`
    const [{ next }] = await tx.$queryRaw<[{ next: Date }]>`
      SELECT GREATEST(
        date_trunc('milliseconds', clock_timestamp()),
        (SELECT max("lastModified") FROM "UserDocument") + interval '1 millisecond'
      )::timestamp(3) AS next`
    return next
  }

  /**
   * Stores the hash of the document as it is stored now.
   */
  private async updateRevisionHash(
    tx: Prisma.TransactionClient,
    id: string,
  ): Promise<UserDocument> {
    const document = await tx.userDocument.findUniqueOrThrow({
      where: { id },
      include: createInclude(true),
    })
    return await tx.userDocument.update({
      where: { id },
      data: { revisionHash: this.getRevisionHash(document) },
      include: createInclude(true),
    })
  }

  getRevisionHash(
    document:
      | UserDocument
      | (UserDocumentCreateInput & { revisionHash?: string }),
  ): string {
    const documentWithoutRevision: Record<string, unknown> = { ...document }
    delete documentWithoutRevision.revisionNumber
    delete documentWithoutRevision.revisionHash
    delete documentWithoutRevision.deleted
    delete documentWithoutRevision.other
    return unsecureHash(documentWithoutRevision)
  }

  async getDocumentById(
    id: string,
    includeOtherFields = false,
  ): Promise<UserDocument | null> {
    const document = await this.prisma.userDocument.findUnique({
      where: {
        id,
      },
      include: createInclude(includeOtherFields),
    })
    return document?.deleted ? null : document
  }

  async getDocumentsOf(
    user: User | string,
    filterBy: DocumentFilters | null = null,
    first: number | null = null,
    after: string | null = null,
    includeOtherFields = false,
  ): Promise<UserDocumentsAndPageInfo> {
    const userId = typeof user === 'string' ? user : user.id
    const cursor = after ? { id: after } : null
    const documents = await this.prisma.userDocument.findMany({
      where: {
        deleted: false,
        users: {
          some: {
            id: userId,
          },
        },
        ...(filterBy?.groupId != null && {
          explicitGroups: {
            some: {
              id: filterBy.groupId,
            },
          },
        }),
      },

      ...(first && {
        take: first + 1,
      }),
      ...(cursor && {
        cursor,
        skip: 1,
      }),
      include: createInclude(includeOtherFields),
    })

    const hasNextPage = !!(first && documents.length > first)

    if (filterBy?.query) {
      // Filtering documents by hand until Prisma.findMany supports full text search
      // TODO: https://github.com/prisma/prisma/issues/1684
      const query = new RegExp(filterBy.query, 'i')
      const searchResult = documents.filter((document) => {
        return (
          query.test(document.title ?? '') ||
          document.contributors.some((contributor) =>
            query.test(
              contributor.entity.name ?? contributor.entity.family ?? '',
            ),
          )
        )
      })
      return {
        documents: searchResult,
        hasNextPage,
      }
    } else {
      const userDocuments = first ? documents.slice(0, first) : documents
      return {
        documents: userDocuments,
        hasNextPage,
      }
    }
  }

  /**
   * The documents (and tombstones of deleted documents) changed after the given checkpoint.
   */
  async getChangedDocumentsOf(
    user: User | string,
    first: number | null = null,
    after: UserChangesCursorInput | null = null,
    includeOtherFields = false,
  ): Promise<UserDocumentsAndPageInfo> {
    const userId = typeof user === 'string' ? user : user.id
    const documents = await this.prisma.userDocument.findMany({
      where: {
        users: {
          some: {
            id: userId,
          },
        },
        // Not a database cursor: the document the checkpoint was taken from may have changed since
        ...(after && {
          OR: [
            { lastModified: { gt: after.lastModified } },
            { lastModified: after.lastModified, id: { gt: after.id } },
          ],
        }),
      },
      orderBy: [{ lastModified: 'asc' }, { id: 'asc' }],
      ...(first && {
        take: first + 1,
      }),
      include: createInclude(includeOtherFields),
    })

    return {
      documents: first ? documents.slice(0, first) : documents,
      hasNextPage: !!(first && documents.length > first),
    }
  }

  /**
   * Adds the document to the library of the user.
   *
   * @param id the id of the document, if the client generated it. Then, adding the same document again (because the answer got lost) is refused instead of creating a duplicate.
   * @param fields the fields of the document that are not covered by its other properties
   */
  async addDocument(
    document: UserDocumentCreateInput,
    userId: string,
    id: string | null = null,
    fields: FieldValueInput[] = [],
  ): Promise<UserDocument | null> {
    const data = {
      ...document,
      other: { create: fields },
      ...(id !== null && { id }),
      revisionHash: '',
      users: { connect: { id: userId } },
      contributors: createContributors(document),
    }
    delete data.authors
    delete data.editors
    delete data.translators
    return await this.prisma.$transaction(async (tx) => {
      // First, as it serializes the changes: of two concurrent additions with the same id, the second one finds the first one
      data.lastModified = await this.nextModificationDate(tx)
      if (id !== null) {
        const existing = await tx.userDocument.findUnique({
          where: { id },
          include: { users: { where: { id: userId } } },
        })
        if (existing?.users.length) {
          throw revisionConflict(existing)
        } else if (existing) {
          throw new GraphQLError('The id is already in use.', {
            extensions: { code: 'BAD_USER_INPUT' },
          })
        }
      }
      const added = await tx.userDocument.create({ data })
      return await this.updateRevisionHash(tx, added.id)
    })
  }

  /**
   * Changes a document of the user, which creates a new revision of it.
   *
   * @param generation the revision the change is based on. If given, the change is refused if it is not the current revision.
   * @param fields the fields of the document that are not covered by its other properties. They replace the ones stored so far; null keeps those.
   * @returns null if the user has no such document
   */
  async updateDocument(
    id: string,
    document: UserDocumentUpdateInput,
    userId: string,
    generation: number | null = null,
    fields: FieldValueInput[] | null = null,
  ): Promise<UserDocument | null> {
    const data = {
      ...document,
      ...(fields && { other: { create: fields } }),
      // An update is the whole document: an article that is no longer in a journal has to lose it
      ...(!document.journalIssue && { journalIssue: { disconnect: true } }),
      contributors: createContributors(document),
    }
    delete data.authors
    delete data.editors
    delete data.translators
    return await this.prisma.$transaction(async (tx) => {
      if (
        !(await this.createRevision(tx, id, userId, generation, {
          deleted: false,
        }))
      ) {
        return null
      }
      await tx.documentContributor.deleteMany({
        where: {
          documentId: id,
        },
      })
      if (fields) {
        await tx.userDocumentOtherField.deleteMany({
          where: {
            documentId: id,
          },
        })
      }
      // The revision belongs to the server
      delete data.lastModified
      delete data.revisionNumber
      delete data.revisionHash
      await tx.userDocument.update({
        where: {
          id,
        },
        data,
      })
      return await this.updateRevisionHash(tx, id)
    })
  }

  /**
   * Deletes a document of the user. The document is kept as tombstone, so that other clients learn about the deletion.
   *
   * @param generation the revision the deletion is based on. If given, the deletion is refused if it is not the current revision.
   * @returns the tombstone - or null if the user has no such document
   */
  async deleteDocument(
    id: string,
    userId: string,
    generation: number | null = null,
  ): Promise<UserDocument | null> {
    return await this.prisma.$transaction(async (tx) => {
      const tombstone = await tx.userDocument.findFirst({
        where: { id, deleted: true, users: { some: { id: userId } } },
        include: createInclude(false),
      })
      if (tombstone) {
        // Deleting again (because the answer got lost) changes nothing
        return tombstone
      }
      if (
        !(await this.createRevision(tx, id, userId, generation, {
          deleted: true,
        }))
      ) {
        return null
      }
      // TODO: Remove the content of the document and, after some retention period, the tombstone itself
      return await this.updateRevisionHash(tx, id)
    })
  }

  /**
   * Optimistic offline lock: the new revision is only created if the document still has the revision the change is based on.
   * The check and the new revision number are one statement, so that of two concurrent changes exactly one succeeds.
   *
   * @returns false if the user has no such document
   * @throws a revision conflict if the change is based on another revision
   */
  private async createRevision(
    tx: Prisma.TransactionClient,
    id: string,
    userId: string,
    generation: number | null,
    data: { deleted: boolean },
  ): Promise<boolean> {
    const owned = { id, deleted: false, users: { some: { id: userId } } }
    const lastModified = await this.nextModificationDate(tx)
    const { count } = await tx.userDocument.updateMany({
      where: {
        ...owned,
        ...(generation !== null && { revisionNumber: generation }),
      },
      data: { ...data, lastModified, revisionNumber: { increment: 1 } },
    })
    if (count === 1) {
      return true
    }
    const current = await tx.userDocument.findFirst({ where: owned })
    if (current) {
      throw revisionConflict(current)
    }
    return false
  }
}

function createContributors(document: { authors?: AddPersonInput[] }) {
  return {
    create: document.authors?.map((author, index) => ({
      entity: {
        create: {
          ...author,
          type: EntityType.PERSON,
        },
      },
      position: index,
      role: ContributorRole.AUTHOR,
    })),
  }
}

function createInclude(includeOtherFields: boolean): {
  contributors: { include: { entity: true } }
  other: boolean
  journalIssue: { include: { journal: true } }
} {
  return {
    contributors: {
      include: {
        entity: true,
      },
    },
    other: includeOtherFields,
    journalIssue: {
      include: {
        journal: true,
      },
    },
  }
}

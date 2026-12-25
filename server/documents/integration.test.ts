import type { GraphQLFormattedError } from 'graphql'
import { gql } from 'graphql-tag'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import * as prisma from '~/server/database/util'
import { resolve } from '~/server/tsyringe'
import { createAuthenticatedClient } from '~/test/apollo.server'
import { removeIds } from '~/test/util'

beforeEach(async () => {
  await prisma.resetToSeed()
})

afterAll(async () => {
  await prisma.disconnect()
})

const userDocumentById = gql`
  fragment Entity on Entity {
    ... on Person {
      id
      family
      given
      suffix
      nonDroppingParticle
      droppingParticle
    }
    ... on Organization {
      id
      name
    }
  }
  query UserDocumentById($id: ID!) {
    userDocument(id: $id) {
      id
      __typename
      citationKeys
      lastModified
      added
      title
      subtitle
      titleAddon
      abstract
      authors {
        ...Entity
      }
      note
      languages
      publicationState
      doi
      keywords
      ... on JournalArticle {
        in {
          id
          journal {
            id
            name
            subtitle
            titleAddon
            issn
          }
          title
          subtitle
          titleAddon
          number
          name
          series
          volume
        }
        pageStart
        pageEnd
        electronicId
        translated {
          translators {
            ...Entity
          }
        }
        published
        annotators {
          ...Entity
        }
        commentators {
          ...Entity
        }
      }
    }
  }
`

describe('query', () => {
  describe('user document', () => {
    it('retrieves fields for articles in journals', async () => {
      const authenticatedClient = await createAuthenticatedClient()
      const result = await authenticatedClient.executeOperation({
        query: userDocumentById,
        variables: { id: 'ckondtcaf000101mh7x9g4gia' },
      })
      expect(result.body).toMatchInlineSnapshot(`
        {
          "kind": "single",
          "singleResult": {
            "data": {
              "userDocument": {
                "__typename": "JournalArticle",
                "abstract": "Epidemiological data demonstrate that regular dietary intake of plant-derived foods and beverages reduces the risk of coronary heart disease and stroke. Among many ingredients, cocoa might be an important mediator. Indeed, recent research demonstrates a beneficial effect of cocoa on blood pressure, insulin resistance, and vascular and platelet function. Although still debated, a range of potential mechanisms through which cocoa might exert its benefits on cardiovascular health have been proposed, including activation of nitric oxide and antioxidant and antiinflammatory effects. This review summarizes the available data on the cardiovascular effects of cocoa, outlines potential mechanisms involved in the response to cocoa, and highlights the potential clinical implications associated with its consumption. ( Circulation. 2009; 119: 1433-1441.)",
                "added": 2000-01-01T00:00:00.000Z,
                "annotators": [],
                "authors": [
                  {
                    "droppingParticle": null,
                    "family": "Corti",
                    "given": "Roberto",
                    "id": "cl9n6ya8a00fokmtk3e3h9qsh",
                    "nonDroppingParticle": null,
                    "suffix": null,
                  },
                  {
                    "droppingParticle": null,
                    "family": "Flammer",
                    "given": "Andreas J.",
                    "id": "cl9n6ya8a00fqkmtk5b0t52mu",
                    "nonDroppingParticle": null,
                    "suffix": null,
                  },
                  {
                    "droppingParticle": null,
                    "family": "Hollenberg",
                    "given": "Norman K.",
                    "id": "cl9n6ya8a00fskmtkytfgznx0",
                    "nonDroppingParticle": null,
                    "suffix": null,
                  },
                  {
                    "droppingParticle": null,
                    "family": "Luscher",
                    "given": "Thomas F.",
                    "id": "cl9n6ycni00jjkmtksyuppbsm",
                    "nonDroppingParticle": null,
                    "suffix": null,
                  },
                ],
                "citationKeys": [],
                "commentators": [],
                "doi": "10.1161/CIRCULATIONAHA.108.827022",
                "electronicId": null,
                "id": "ckondtcaf000101mh7x9g4gia",
                "in": {
                  "id": "ckslizms5000109jv3yx80ujf",
                  "journal": {
                    "id": "ckslj094u000309jvdpng93mk",
                    "issn": [],
                    "name": "Circulation",
                    "subtitle": null,
                    "titleAddon": null,
                  },
                  "name": null,
                  "number": "10",
                  "series": null,
                  "subtitle": null,
                  "title": null,
                  "titleAddon": null,
                  "volume": "119",
                },
                "keywords": [
                  "cocoa",
                  "endothelium",
                  "hypertension",
                  "platelets",
                ],
                "languages": [],
                "lastModified": 2021-01-01T00:00:00.000Z,
                "note": null,
                "pageEnd": "1441",
                "pageStart": "1433",
                "publicationState": null,
                "published": "2009",
                "subtitle": null,
                "title": "Cocoa and Cardiovascular Health",
                "titleAddon": null,
                "translated": null,
              },
            },
            "errors": undefined,
          },
        }
      `)
    })
  })
})

describe('roundtrip', () => {
  describe('journal articles', () => {
    const testArticle = {
      title: 'Test Title',
      authors: [
        { person: { family: 'Test Author' } },
        { person: { family: 'Second Test Author' } },
      ],
      abstract: 'Some abstract',
      keywords: ['keyword1', 'keyword2'],
      doi: 'doi which does not exist',
      in: {
        journal: {
          name: 'Journal of great things',
        },
        volume: '15',
        number: '10',
      },
      pageStart: '2779',
      pageEnd: '2811',
      published: '2011',
    }
    it('add user document + query', async () => {
      const addUserDocument = gql`
        mutation AddUserDocument($input: AddUserDocumentInput!) {
          addUserDocument(input: $input) {
            id
          }
        }
      `
      const authenticatedClient = await createAuthenticatedClient()
      const addResult = await authenticatedClient.executeOperation({
        query: addUserDocument,
        variables: {
          input: {
            journalArticle: testArticle,
          },
        },
      })
      expect(addResult.body).toMatchInlineSnapshot(
        {
          singleResult: {
            data: {
              addUserDocument: {
                // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
                id: expect.any(String),
              },
            },
          },
        },
        `
        {
          "kind": "single",
          "singleResult": {
            "data": {
              "addUserDocument": {
                "id": Any<String>,
              },
            },
            "errors": undefined,
          },
        }
      `,
      )

      if (addResult.body.kind !== 'single') {
        throw new Error('Expected single result')
      }
      // @ts-expect-error --- is not a typed graphql doc
      const id = addResult.body.singleResult.data?.addUserDocument.id as string
      const result = await authenticatedClient.executeOperation({
        query: userDocumentById,
        variables: { id },
      })
      expect(removeIds(result.body)).toMatchInlineSnapshot(
        {
          singleResult: {
            data: {
              userDocument: {
                // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
                added: expect.any(Date),
                // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
                lastModified: expect.any(Date),
              },
            },
          },
        },
        `
        {
          "kind": "single",
          "singleResult": {
            "data": {
              "userDocument": {
                "__typename": "JournalArticle",
                "abstract": "Some abstract",
                "added": Any<Date>,
                "annotators": [],
                "authors": [
                  {
                    "droppingParticle": null,
                    "family": "Test Author",
                    "given": null,
                    "nonDroppingParticle": null,
                    "suffix": null,
                  },
                  {
                    "droppingParticle": null,
                    "family": "Second Test Author",
                    "given": null,
                    "nonDroppingParticle": null,
                    "suffix": null,
                  },
                ],
                "citationKeys": [],
                "commentators": [],
                "doi": "doi which does not exist",
                "electronicId": null,
                "in": {
                  "journal": {
                    "issn": [],
                    "name": "Journal of great things",
                    "subtitle": null,
                    "titleAddon": null,
                  },
                  "name": null,
                  "number": "10",
                  "series": null,
                  "subtitle": null,
                  "title": null,
                  "titleAddon": null,
                  "volume": "15",
                },
                "keywords": [
                  "keyword1",
                  "keyword2",
                ],
                "languages": [],
                "lastModified": Any<Date>,
                "note": null,
                "pageEnd": "2811",
                "pageStart": "2779",
                "publicationState": null,
                "published": "2011",
                "subtitle": null,
                "title": "Test Title",
                "titleAddon": null,
                "translated": null,
              },
            },
            "errors": undefined,
          },
        }
      `,
      )
    })
    it('update user document + query', async () => {
      const updateUserDocument = gql`
        mutation UpdateUserDocument($input: UpdateUserDocumentInput!) {
          updateUserDocument(input: $input) {
            id
          }
        }
      `
      const authenticatedClient = await createAuthenticatedClient()
      const updateResult = await authenticatedClient.executeOperation({
        query: updateUserDocument,
        variables: {
          input: {
            id: 'ckondtcaf000101mh7x9g4gia',
            journalArticle: testArticle,
          },
        },
      })
      expect(updateResult.body).toMatchInlineSnapshot(`
        {
          "kind": "single",
          "singleResult": {
            "data": {
              "updateUserDocument": {
                "id": "ckondtcaf000101mh7x9g4gia",
              },
            },
            "errors": undefined,
          },
        }
      `)

      const result = await authenticatedClient.executeOperation({
        query: userDocumentById,
        variables: { id: 'ckondtcaf000101mh7x9g4gia' },
      })
      expect(removeIds(result.body)).toMatchInlineSnapshot(
        {
          singleResult: {
            data: {
              userDocument: {
                // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
                lastModified: expect.any(Date),
              },
            },
          },
        },
        `
        {
          "kind": "single",
          "singleResult": {
            "data": {
              "userDocument": {
                "__typename": "JournalArticle",
                "abstract": "Some abstract",
                "added": 2000-01-01T00:00:00.000Z,
                "annotators": [],
                "authors": [
                  {
                    "droppingParticle": null,
                    "family": "Test Author",
                    "given": null,
                    "nonDroppingParticle": null,
                    "suffix": null,
                  },
                  {
                    "droppingParticle": null,
                    "family": "Second Test Author",
                    "given": null,
                    "nonDroppingParticle": null,
                    "suffix": null,
                  },
                ],
                "citationKeys": [],
                "commentators": [],
                "doi": "doi which does not exist",
                "electronicId": null,
                "in": {
                  "journal": {
                    "issn": [],
                    "name": "Journal of great things",
                    "subtitle": null,
                    "titleAddon": null,
                  },
                  "name": null,
                  "number": "10",
                  "series": null,
                  "subtitle": null,
                  "title": null,
                  "titleAddon": null,
                  "volume": "15",
                },
                "keywords": [
                  "keyword1",
                  "keyword2",
                ],
                "languages": [],
                "lastModified": Any<Date>,
                "note": null,
                "pageEnd": "2811",
                "pageStart": "2779",
                "publicationState": null,
                "published": "2011",
                "subtitle": null,
                "title": "Test Title",
                "titleAddon": null,
                "translated": null,
              },
            },
            "errors": undefined,
          },
        }
      `,
      )
    })
  })
})

describe('sync', () => {
  const documentId = 'ckondtcaf000101mh7x9g4gia'

  const changesQuery = gql`
    query Changes($after: UserChangesCursorInput) {
      me {
        changes(after: $after) {
          edges {
            id
            node {
              title
            }
            revision {
              generation
            }
          }
          pageInfo {
            endCursor {
              id
              lastModified
            }
          }
        }
      }
    }
  `
  const addMutation = gql`
    mutation Add($input: AddUserDocumentInput!) {
      addUserDocument(input: $input) {
        id
        revision {
          generation
        }
      }
    }
  `
  const updateMutation = gql`
    mutation Update($input: UpdateUserDocumentInput!) {
      updateUserDocument(input: $input) {
        id
        revision {
          generation
        }
      }
    }
  `
  const deleteMutation = gql`
    mutation Delete($input: DeleteUserDocumentInput!) {
      deleteUserDocument(input: $input) {
        generation
      }
    }
  `
  const titleQuery = gql`
    query Title($id: ID!) {
      userDocument(id: $id) {
        title
      }
    }
  `

  interface Edge {
    id: string
    node: { title: string } | null
    revision: { generation: number }
  }

  /** Runs the operation as the test user and returns its `data` and its first error. */
  async function run<TData = unknown>(
    query: ReturnType<typeof gql>,
    variables: Record<string, unknown> = {},
  ): Promise<{ data?: TData | null; error?: GraphQLFormattedError }> {
    const client = await createAuthenticatedClient()
    const { body } = await client.executeOperation<TData>({ query, variables })
    if (body.kind !== 'single') {
      throw new Error('Expected single result')
    }
    return {
      data: body.singleResult.data,
      error: body.singleResult.errors?.[0],
    }
  }

  /** Pulls the changes after the given checkpoint. */
  async function pull(after?: unknown) {
    const { data } = await run<{
      me: { changes: { edges: Edge[]; pageInfo: { endCursor: unknown } } }
    }>(changesQuery, { after })
    if (!data) {
      throw new Error('Expected changes')
    }
    return {
      edges: data.me.changes.edges,
      checkpoint: data.me.changes.pageInfo.endCursor,
    }
  }

  function update(title: string, generation?: number) {
    return run(updateMutation, {
      input: { id: documentId, generation, journalArticle: { title } },
    })
  }

  it('first pull offers all documents', async () => {
    const { edges } = await pull()
    expect(edges.map((edge) => edge.revision.generation)).toEqual([
      1, 1, 1, 1, 1, 1,
    ])
  })

  it('update creates a new revision, which is offered after the checkpoint', async () => {
    const { checkpoint } = await pull()

    const { data } = await update('Changed', 1)
    expect(data).toEqual({
      updateUserDocument: { id: documentId, revision: { generation: 2 } },
    })

    const { edges, checkpoint: nextCheckpoint } = await pull(checkpoint)
    expect(edges).toEqual([
      {
        id: documentId,
        node: { title: 'Changed' },
        revision: { generation: 2 },
      },
    ])
    expect((await pull(nextCheckpoint)).edges).toEqual([])
  })

  it('update based on an outdated revision is refused', async () => {
    await update('Changed first', 1)

    const { data, error } = await update('Changed second', 1)

    expect(data).toEqual({ updateUserDocument: null })
    expect(error?.extensions).toMatchObject({
      code: 'REVISION_CONFLICT',
      revision: { generation: 2 },
    })
    expect((await run(titleQuery, { id: documentId })).data).toEqual({
      userDocument: { title: 'Changed first' },
    })
  })

  it('of two concurrent updates based on the same revision, one is refused', async () => {
    const results = await Promise.all([
      update('Changed by A', 1),
      update('Changed by B', 1),
    ])

    const codes = results.map((result) => result.error?.extensions?.code)
    expect(codes.filter((code) => code === 'REVISION_CONFLICT')).toHaveLength(1)
    expect(codes.filter((code) => code === undefined)).toHaveLength(1)
    const { edges } = await pull()
    expect(edges.at(-1)).toMatchObject({
      id: documentId,
      revision: { generation: 2 },
    })
  })

  it('update without revision overwrites', async () => {
    await update('Changed first', 1)

    const { data } = await update('Changed second')

    expect(data).toEqual({
      updateUserDocument: { id: documentId, revision: { generation: 3 } },
    })
  })

  it('delete leaves a tombstone, which is offered after the checkpoint', async () => {
    const { checkpoint } = await pull()
    const input = { id: documentId, generation: 1 }

    const { data } = await run(deleteMutation, { input })
    expect(data).toEqual({ deleteUserDocument: { generation: 2 } })

    expect((await run(titleQuery, { id: documentId })).data).toEqual({
      userDocument: null,
    })
    expect((await pull(checkpoint)).edges).toEqual([
      { id: documentId, node: null, revision: { generation: 2 } },
    ])
    // Deleting again - because the answer got lost - changes nothing
    expect((await run(deleteMutation, { input })).data).toEqual(data)
    expect((await update('Changed', 2)).data).toEqual({
      updateUserDocument: null,
    })
  })

  it('delete based on an outdated revision is refused', async () => {
    await update('Changed', 1)

    const { error } = await run(deleteMutation, {
      input: { id: documentId, generation: 1 },
    })

    expect(error?.extensions).toMatchObject({
      code: 'REVISION_CONFLICT',
      revision: { generation: 2 },
    })
    expect((await run(titleQuery, { id: documentId })).data).toEqual({
      userDocument: { title: 'Changed' },
    })
  })

  it('added document is offered after the checkpoint and not added twice', async () => {
    const { checkpoint } = await pull()
    const input = {
      id: 'tz4a98xxat96iws9zmbrgj3a',
      journalArticle: { title: 'New' },
    }

    const { data } = await run(addMutation, { input })
    expect(data).toEqual({
      addUserDocument: { id: input.id, revision: { generation: 1 } },
    })

    const { error } = await run(addMutation, { input })
    expect(error?.extensions).toMatchObject({
      code: 'REVISION_CONFLICT',
      revision: { generation: 1 },
    })
    expect((await pull(checkpoint)).edges).toEqual([
      { id: input.id, node: { title: 'New' }, revision: { generation: 1 } },
    ])
  })

  it('of two concurrent additions with the same id, one is refused', async () => {
    const input = {
      id: 'tz4a98xxat96iws9zmbrgj3a',
      journalArticle: { title: 'New' },
    }

    const results = await Promise.all([
      run(addMutation, { input }),
      run(addMutation, { input }),
    ])

    const codes = results.map((result) => result.error?.extensions?.code)
    expect(codes.filter((code) => code === 'REVISION_CONFLICT')).toHaveLength(1)
    expect(codes.filter((code) => code === undefined)).toHaveLength(1)
  })

  it('refuses an id that is no CUID', async () => {
    const { error } = await run(addMutation, {
      input: { id: '../etc', journalArticle: { title: 'New' } },
    })
    expect(error?.extensions).toMatchObject({ code: 'BAD_USER_INPUT' })
  })

  describe('fields', () => {
    const id = 'pfh0haxfpzowht3oi213cqos'
    const selection = `
      __typename
      title
      fields {
        field
        value
      }
    `
    const addWithFields = gql`
      mutation AddWithFields($input: AddUserDocumentInput!) {
        addUserDocument(input: $input) {
          ${selection}
        }
      }
    `
    const updateWithFields = gql`
      mutation UpdateWithFields($input: UpdateUserDocumentInput!) {
        updateUserDocument(input: $input) {
          ${selection}
        }
      }
    `
    const changesWithFields = gql`
      query ChangesWithFields($after: UserChangesCursorInput) {
        me {
          changes(after: $after) {
            edges {
              node {
                ${selection}
              }
            }
          }
        }
      }
    `

    it('are kept for a document of any type', async () => {
      const { checkpoint } = await pull()

      const added = await run(addWithFields, {
        input: {
          id,
          other: { title: 'Honey' },
          fields: [
            { field: 'publisher', value: '{Beehive} Press' },
            { field: 'entrytype', value: 'book' },
          ],
        },
      })
      const book = {
        __typename: 'Other',
        title: 'Honey',
        fields: [
          { field: 'entrytype', value: 'book' },
          { field: 'publisher', value: '{Beehive} Press' },
        ],
      }
      expect(added.data).toEqual({ addUserDocument: book })
      expect(
        (await run(changesWithFields, { after: checkpoint })).data,
      ).toEqual({ me: { changes: { edges: [{ node: book }] } } })
    })

    it('are replaced by an update', async () => {
      await run(addWithFields, {
        input: {
          id,
          other: { title: 'Honey' },
          fields: [{ field: 'publisher', value: 'Beehive Press' }],
        },
      })

      const updated = await run(updateWithFields, {
        input: {
          id,
          generation: 1,
          journalArticle: { title: 'Honey' },
          fields: [{ field: 'year', value: '2019' }],
        },
      })

      expect(updated.data).toEqual({
        updateUserDocument: {
          __typename: 'JournalArticle',
          title: 'Honey',
          fields: [{ field: 'year', value: '2019' }],
        },
      })
    })

    it('are kept by an update without fields', async () => {
      const fields = [{ field: 'publisher', value: 'Beehive Press' }]
      await run(addWithFields, {
        input: { id, other: { title: 'Honey' }, fields },
      })

      const updated = await run(updateWithFields, {
        input: { id, generation: 1, other: { title: 'More honey' } },
      })

      expect(updated.data).toEqual({
        updateUserDocument: {
          __typename: 'Other',
          title: 'More honey',
          fields,
        },
      })
    })

    it('an update without journal removes the journal', async () => {
      const article = gql`
        mutation UpdateArticle($input: UpdateUserDocumentInput!) {
          updateUserDocument(input: $input) {
            ... on JournalArticle {
              in {
                journal {
                  name
                }
              }
            }
          }
        }
      `
      await run(addWithFields, {
        input: {
          id,
          journalArticle: { in: { journal: { name: 'Bee World' } } },
        },
      })

      const updated = await run(article, {
        input: { id, generation: 1, journalArticle: { title: 'Honey' } },
      })

      expect(updated.data).toEqual({ updateUserDocument: { in: null } })
    })

    it('are refused if one is given twice', async () => {
      const { error } = await run(addWithFields, {
        input: {
          other: { title: 'Honey' },
          fields: [
            { field: 'year', value: '2019' },
            { field: 'year', value: '2020' },
          ],
        },
      })
      expect(error?.extensions).toMatchObject({ code: 'BAD_USER_INPUT' })
    })
  })

  it('does not change documents of other users', async () => {
    const foreign = await resolve('PrismaClient').userDocument.create({
      data: { type: 'OTHER', title: 'Foreign', revisionHash: '' },
    })

    const updated = await run(updateMutation, {
      input: { id: foreign.id, journalArticle: { title: 'Changed' } },
    })
    const deleted = await run(deleteMutation, { input: { id: foreign.id } })
    const added = await run(addMutation, {
      input: { id: foreign.id, journalArticle: { title: 'Changed' } },
    })

    expect(updated.data).toEqual({ updateUserDocument: null })
    expect(deleted.data).toEqual({ deleteUserDocument: null })
    expect(added.error?.extensions).toMatchObject({ code: 'BAD_USER_INPUT' })
    expect(
      await resolve('PrismaClient').userDocument.findUnique({
        where: { id: foreign.id },
      }),
    ).toEqual(foreign)
  })
})

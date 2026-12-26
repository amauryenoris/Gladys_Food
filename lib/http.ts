import { z } from 'zod'
import { parseInput } from './errors'

export type IdContext = { params: Promise<{ id: string }> }

export const readId = async (context: IdContext) => parseInput(z.uuid(), (await context.params).id)

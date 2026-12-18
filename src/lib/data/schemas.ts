import { z } from "zod";

/** A row's values as sent by clients: column key -> JSON primitive. Values are validated against column types by the engine. */
export const rowDataSchema = z.record(z.string().max(60), z.union([z.string().max(10_000), z.number(), z.boolean(), z.null()]));

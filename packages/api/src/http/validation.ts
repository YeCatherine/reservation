/**
 * Request and response validation against the OpenAPI schemas.
 */
import { BadRequestException } from '@nestjs/common';
import Ajv2020, { type ValidateFunction } from 'ajv/dist/2020';
import addFormats from 'ajv-formats';
import { document, schemas } from './openapi';

export type SchemaName = keyof typeof schemas;

const ajv = new Ajv2020({ allErrors: true, strict: true });
addFormats(ajv);
// Register each component under its own id; '#/components/schemas/X' refs
// become 'X' so they resolve between registered schemas.
const localRefs = (schema: unknown) =>
  JSON.parse(
    JSON.stringify(schema).replace(/"#\/components\/schemas\/(\w+)"/g, '"$1"')
  );
for (const [name, schema] of Object.entries(schemas)) {
  ajv.addSchema({ ...localRefs(schema), $id: name });
}

const compiled = new Map<unknown, ValidateFunction>();
export function validator(schema: object): ValidateFunction {
  let fn = compiled.get(schema);
  if (!fn) {
    fn = ajv.compile(localRefs(schema));
    compiled.set(schema, fn);
  }
  return fn;
}

function describe(fn: ValidateFunction): string[] {
  return (fn.errors ?? []).map(
    (e) =>
      `${e.instancePath || 'body'} ${e.message ?? 'is invalid'}${
        e.keyword === 'additionalProperties'
          ? ` (${(e.params as { additionalProperty: string }).additionalProperty})`
          : ''
      }`
  );
}

/** The body if it matches the named schema; otherwise a 400 listing what is wrong. */
export function parseBody<T>(name: SchemaName, body: unknown): T {
  const fn = validator({ $ref: name });
  if (!fn(body)) throw new BadRequestException(describe(fn));
  return body as T;
}

/** A path or query value that must match a schema (uuid, date-time, ...). */
export function parseParam(
  name: string,
  value: unknown,
  schema: object
): string {
  const fn = validator(schema);
  if (typeof value !== 'string' || !fn(value)) {
    throw new BadRequestException([
      `${name} ${fn.errors?.[0]?.message ?? 'is required'}`,
    ]);
  }
  return value;
}

export const UUID = { type: 'string', format: 'uuid' } as const;
export const INSTANT = { type: 'string', format: 'date-time' } as const;

type Operation = {
  responses: Record<string, { content?: Record<string, { schema: object }> }>;
};

/** The response schema the contract promises for an operation and status. */
export function responseSchema(
  path: string,
  method: string,
  status: number
): object | undefined {
  const paths = document.paths as unknown as Record<
    string,
    Record<string, Operation>
  >;
  return paths[path]?.[method]?.responses[String(status)]?.content?.[
    'application/json'
  ]?.schema;
}

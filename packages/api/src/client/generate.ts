import openapiTS, { astToString } from 'openapi-typescript';
import { document } from '../http/openapi';

const HEADER = `/**
 * Generated from src/http/openapi.ts by \`npm run api:types\`. Do not edit.
 */

`;

export async function generateClientTypes(): Promise<string> {
  const ast = await openapiTS(JSON.parse(JSON.stringify(document)));
  return HEADER + astToString(ast);
}

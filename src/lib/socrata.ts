import type { Row } from './types';

const TIMEOUT_MS = 20_000;

export interface Source {
  readonly host: string;
  readonly dataset: string;
}

export interface Query {
  readonly select?: string;
  readonly where?: string;
  readonly group?: string;
  readonly order?: string;
  readonly limit?: number;
}

/** A failure worth showing to the reader, in words they can use. */
export class SourceError extends Error {
  override readonly name = 'SourceError';
}

export const quote = (value: string): string => `'${value.replace(/'/g, "''")}'`;

export const allOf = (...parts: readonly (string | undefined | null)[]): string =>
  parts.filter(Boolean).join(' AND ');

/** Fields as one upper-case string without apostrophes, so JOE'S and JOES match. */
const joined = (fields: readonly string[]): string =>
  `replace(upper(${fields.map((field) => `coalesce(${field},'')`).join(" || ' ' || ")}),'''','')`;

export function nameSearch(fields: readonly string[], tokens: readonly string[]): string {
  return tokens
    .map((token) => `${joined(fields)} like ${quote(`%${token}%`)}`)
    .join(' AND ');
}

export const addressSearch = (fields: readonly string[], key: string): string =>
  `${joined(fields)} like ${quote(`${key.replace(/ /g, '%')}%`)}`;

export function buildUrl(source: Source, query: Query): string {
  const url = new URL(`https://${source.host}/resource/${source.dataset}.json`);
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== '') url.searchParams.set(`$${key}`, String(value));
  }
  return url.toString();
}

function statusMessage(status: number): string {
  if (status === 429) return 'The city is getting too many requests. Wait a minute and try again.';
  if (status >= 500) return "The city's data service is down right now.";
  return `The city's data service refused the request (${status}).`;
}

async function request(url: string, signal?: AbortSignal): Promise<Response> {
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  try {
    return await fetch(url, { signal: signal ? AbortSignal.any([signal, timeout]) : timeout });
  } catch (error) {
    const name = error instanceof Error || error instanceof DOMException ? error.name : '';
    if (name === 'AbortError') throw error;
    if (name === 'TimeoutError') throw new SourceError("The city's data service took too long to answer.");
    throw new SourceError("Could not reach the city's data service. Check your connection.");
  }
}

export async function fetchRows(source: Source, query: Query, signal?: AbortSignal): Promise<Row[]> {
  const response = await request(buildUrl(source, query), signal);
  if (!response.ok) throw new SourceError(statusMessage(response.status));
  const body: unknown = await response.json().catch(() => null);
  if (!Array.isArray(body)) throw new SourceError('The city sent back something unexpected.');
  return body as Row[];
}

import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { QueryState } from './states';

const refetch = () => Promise.reject(new Error('not used'));
const render = (query: { data: string | undefined; isError: boolean }) =>
  renderToStaticMarkup(
    <QueryState query={{ ...query, refetch }}>{(data) => <p>{data}</p>}</QueryState>,
  );

test('announces loading, then shows the data', () => {
  expect(render({ data: undefined, isError: false })).toContain('role="status"');
  expect(render({ data: 'ready', isError: false })).toBe('<p>ready</p>');
});

test('an error can be retried', () => {
  const html = render({ data: undefined, isError: true });
  expect(html).toContain('role="alert"');
  expect(html).toContain('Reintentar');
});

test('a failed refresh keeps the data already on screen', () => {
  expect(render({ data: 'ready', isError: true })).toBe('<p>ready</p>');
});

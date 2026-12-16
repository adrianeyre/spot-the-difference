import { render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

/** The render store's credits.json, as render-levels.mjs writes it from the asset manifest. */
const CREDITS = {
  schema: 1,
  assets: [
    {
      id: 'ph:park_bench',
      name: 'Park bench',
      author: 'Jorge Camacho',
      licence: 'CC0 1.0',
      licenceUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
      sourceUrl: 'https://polyhaven.com/a/park_bench',
    },
    {
      id: 'priv:car',
      name: 'Hatchback car',
      author: 'Studio X',
      licence: 'Royalty-free (store licence)',
      licenceUrl: 'https://example.com/licence',
      sourceUrl: 'https://example.com/car',
    },
  ],
};

async function renderSettings(realistic: boolean) {
  vi.resetModules();
  vi.stubEnv('VITE_REALISTIC_LEVELS', realistic ? '1' : '');
  const fetchMock = vi.fn(async () => new Response(JSON.stringify(CREDITS)));
  vi.stubGlobal('fetch', fetchMock);
  const { default: SettingsScreen } = await import('./SettingsScreen');
  render(<SettingsScreen />);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('SettingsScreen level image credits', () => {
  it('lists every asset the shipped level images use, with author and licence, from credits.json', async () => {
    const fetchMock = await renderSettings(true);
    const list = await screen.findByTestId('level-credits');
    expect(fetchMock).toHaveBeenCalledWith(expect.stringMatching(/renders\/credits\.json$/));
    expect(screen.getByRole('heading', { name: 'Level images' })).toBeInTheDocument();
    const items = within(list).getAllByRole('listitem');
    expect(items.map((li) => li.textContent)).toEqual(
      CREDITS.assets.map((c) => `${c.name} by ${c.author} (${c.licence})`),
    );
    for (const c of CREDITS.assets) {
      expect(within(list).getByRole('link', { name: c.name })).toHaveAttribute('href', c.sourceUrl);
      expect(within(list).getByRole('link', { name: c.licence })).toHaveAttribute(
        'href',
        c.licenceUrl,
      );
    }
  });

  it('shows no level image credits while the levels are not rendered images', async () => {
    const fetchMock = await renderSettings(false);
    expect(await screen.findByRole('heading', { name: 'Avatar' })).toBeInTheDocument();
    expect(screen.queryByTestId('level-credits')).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

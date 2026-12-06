import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import Changelog from '../legal/Changelog';
import { SiteFooter } from './SiteFooter';

describe('SiteFooter', () => {
  it('lists the design credit, the version and every policy, in a labelled navigation', () => {
    render(<SiteFooter />);
    const nav = screen.getByRole('navigation', { name: 'About Spot the Difference' });
    const names = within(nav)
      .getAllByRole('button')
      .map((b) => b.getAttribute('aria-label') ?? b.textContent);
    expect(names).toEqual([
      'Website design',
      `Version: ${__APP_VERSION__}, changelog`,
      'Privacy Policy',
      'Terms and Conditions',
      'Cookie Policy',
      'Accessibility',
    ]);
    for (const button of within(nav).getAllByRole('button')) {
      expect(button).toHaveAttribute('aria-haspopup', 'dialog');
    }
  });

  it.each([
    ['Website design', 'Website design', 'Design and build'],
    [/^Version:/, 'Changelog', /No releases yet|##|Features|Bug Fixes/],
    ['Privacy Policy', 'Privacy Policy', 'The short version'],
    ['Terms and Conditions', 'Terms and Conditions', 'Using the game'],
    ['Cookie Policy', 'Cookie Policy', 'No cookies'],
    ['Accessibility', 'Accessibility', /WCAG\) 2\.2/],
  ])('opens %s in a dialog, and gives focus back on close', async (button, title, text) => {
    const user = userEvent.setup();
    render(<SiteFooter />);
    const opener = screen.getByRole('button', { name: button });
    await user.click(opener);
    const dialog = await screen.findByRole('dialog', { name: title });
    expect(await within(dialog).findAllByText(text)).not.toHaveLength(0);
    expect(within(dialog).getByRole('button', { name: /^Close / })).toHaveFocus();
    await user.click(within(dialog).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog', { name: title })).toBeNull();
    expect(opener).toHaveFocus();
  });

  it('closes a dialog with Escape', async () => {
    const user = userEvent.setup();
    render(<SiteFooter />);
    await user.click(screen.getByRole('button', { name: 'Cookie Policy' }));
    expect(screen.getByRole('dialog', { name: 'Cookie Policy' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Cookie Policy' })).toBeNull();
  });

  it('lists the one item the game stores, by its real key', async () => {
    const user = userEvent.setup();
    render(<SiteFooter />);
    await user.click(screen.getByRole('button', { name: 'Cookie Policy' }));
    const table = screen.getByRole('table', { name: /Browser storage/ });
    expect(within(table).getByText('spot-the-difference/save')).toBeInTheDocument();
  });
});

describe('Changelog', () => {
  it('renders releases as headings under the dialog title, with links that say they open a new tab', () => {
    render(
      <Changelog
        text={
          '## [1.1.0](https://github.com/o/r/compare/v1.0.0...v1.1.0) (2026-12-06)\n\n### Features\n\n* a sticky footer\n'
        }
      />,
    );
    expect(screen.getByRole('heading', { level: 3, name: /1\.1\.0/ })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 4, name: 'Features' })).toBeInTheDocument();
    const link = screen.getByRole('link', { name: /1\.1\.0.*opens in a new tab/ });
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('says there are no releases yet before the first one', () => {
    render(<Changelog text="" />);
    expect(screen.getByText(/No releases yet/)).toBeInTheDocument();
  });

  it('never renders raw HTML from the changelog', () => {
    const { container } = render(<Changelog text={'<img src=x onerror="alert(1)">\n\nplain'} />);
    expect(container.querySelector('img')).toBeNull();
  });
});

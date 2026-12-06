import { describe, expect, it } from 'vitest';
import { DEFAULTS, OPTIONS, OPTIONS_BY_ID } from './catalogue';
import type { AvatarConfig } from './config';
import { thumbRequest } from './thumbs';

const draft: AvatarConfig = {
  ...DEFAULTS,
  theme: 'theme-pirate',
  palette: 'palette-ocean',
  hairStyle: 'hair-bald',
  headwear: 'hat-knight',
  accessory: 'acc-sword',
  expression: 'face-wink',
  pet: 'pet-cat',
};
const req = (id: string, d: AvatarConfig = draft) => thumbRequest(OPTIONS_BY_ID.get(id)!, d);

describe('avatar option thumbnails (AV5)', () => {
  it('gives every option except "no companion" a 3D thumbnail', () => {
    const none = OPTIONS.filter((o) => req(o.id) === null).map((o) => o.id);
    expect(none).toEqual(['pet-none']);
  });

  it('shows each option applied to the avatar being edited', () => {
    for (const o of OPTIONS) {
      const r = req(o.id);
      if (r) expect(r.config[o.category], o.id).toBe(o.id);
    }
  });

  it('frames each category on what it changes', () => {
    expect(req('theme-viking')!.focus).toBe('figure');
    expect(req('hair-afro')!.focus).toBe('head');
    expect(req('eyes-green')!.focus).toBe('eyes');
    expect(req('hat-fedora')).toMatchObject({ focus: 'item', part: 'hat-fedora' });
    expect(req('acc-bow')).toMatchObject({ focus: 'item', part: 'acc-bow' });
    expect(req('pet-bear')!.focus).toBe('pet');
    // "None" shows the avatar without the item.
    expect(req('hat-none')!.focus).toBe('head');
    expect(req('acc-none')!.focus).toBe('figure');
  });

  it('shows themes in their own colours, never the chosen palette', () => {
    expect(req('theme-samurai')!.config.palette).toBe('palette-theme');
    expect(req('palette-forest')!.config.palette).toBe('palette-forest');
  });

  it('keeps head close-ups clear of hats and held items, and pets out of every thumbnail but their own', () => {
    const hair = req('hair-afro')!.config;
    expect(hair.headwear).toBe('hat-none');
    expect(hair.accessory).toBe('acc-none');
    for (const o of OPTIONS.filter((x) => x.category !== 'pet'))
      expect(req(o.id)!.config.pet, o.id).toBe('pet-none');
  });

  it('shows hair colours on hair and eye colours with open eyes', () => {
    expect(req('haircol-copper')!.config.hairStyle).not.toBe('hair-bald');
    expect(req('eyes-blue')!.config.expression).toBe(DEFAULTS.expression);
  });

  it('shares thumbnails across unrelated changes and re-renders when what they show changes', () => {
    const other: AvatarConfig = { ...draft, bodyShape: 'body-tall', accessory: 'acc-book' };
    expect(req('pet-bear', other)!.key).toBe(req('pet-bear')!.key);
    expect(req('hat-fedora', other)!.key).toBe(req('hat-fedora')!.key);
    expect(req('hair-afro', other)!.key).toBe(req('hair-afro')!.key);
    const recoloured: AvatarConfig = { ...draft, hairColour: 'haircol-ginger' };
    expect(req('hair-afro', recoloured)!.key).not.toBe(req('hair-afro')!.key);
    expect(req('theme-ninja', { ...draft, theme: 'theme-knight' })!.key).toBe(
      req('theme-ninja')!.key,
    );
  });
});

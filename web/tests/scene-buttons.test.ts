// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { renderSceneCards } from '../src/scene-buttons';
import { SCENES, type Scene } from '../src/scenes';

describe('scene cards', () => {
  it('renders a card per scene, reports clicks, and drives the banner', () => {
    const host = document.createElement('div');
    const banner = document.createElement('p');
    const onPick = vi.fn<(s: Scene | null) => void>();
    const ui = renderSceneCards(host, banner, SCENES, onPick);

    const titles = [...host.querySelectorAll('h3')].map((h) => h.textContent);
    expect(titles).toEqual(SCENES.map((s) => s.title));
    const buttons = [...host.querySelectorAll<HTMLButtonElement>('button[aria-pressed]')];
    expect(buttons).toHaveLength(SCENES.length);
    expect(buttons[0]!.getAttribute('aria-label')).toBe(`Show me: ${SCENES[0]!.title}`);
    expect(banner.hidden).toBe(true);

    buttons[3]!.click();
    expect(onPick).toHaveBeenCalledWith(SCENES[3]);

    ui.setActive(SCENES[3]!.id);
    expect(buttons[3]!.getAttribute('aria-pressed')).toBe('true');
    expect(buttons[0]!.getAttribute('aria-pressed')).toBe('false');
    expect(banner.hidden).toBe(false);
    expect(banner.textContent).toContain(SCENES[3]!.caption);

    banner.querySelector('button')!.click();
    expect(onPick).toHaveBeenLastCalledWith(null);
    ui.setActive(null);
    expect(banner.hidden).toBe(true);
  });
});

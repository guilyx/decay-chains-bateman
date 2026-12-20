// The "Show me" scene cards and the banner above the chart. Kept apart from
// main.ts so it can be DOM-tested (tests/scene-buttons.test.ts).
import type { Scene } from './scenes';

export const LEARNING_URL =
  'https://github.com/guilyx/decay-chains-bateman/blob/master/docs/LEARNING.md#flashcards';

export interface SceneUi {
  /** mark one scene as active (or none) and show its caption above the chart */
  setActive(id: string | null): void;
}

export function renderSceneCards(
  host: HTMLElement,
  banner: HTMLElement,
  scenes: readonly Scene[],
  onPick: (scene: Scene | null) => void,
): SceneUi {
  host.replaceChildren();
  const buttons = new Map<string, HTMLButtonElement>();
  for (const scene of scenes) {
    const card = document.createElement('article');
    card.className = 'scene';
    const h = document.createElement('h3');
    h.textContent = scene.title;
    const p = document.createElement('p');
    p.textContent = scene.caption;
    const row = document.createElement('div');
    row.className = 'scene-row';
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn small';
    b.textContent = 'Show me';
    b.setAttribute('aria-label', `Show me: ${scene.title}`);
    b.setAttribute('aria-pressed', 'false');
    b.addEventListener('click', () => {
      onPick(scene);
    });
    const a = document.createElement('a');
    a.href = LEARNING_URL;
    a.className = 'scene-card-link';
    a.textContent = 'Flashcard';
    a.title = scene.card;
    row.append(b, a);
    card.append(h, p, row);
    buttons.set(scene.id, b);
    host.append(card);
  }

  const text = document.createElement('span');
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'link';
  close.textContent = 'clear';
  close.setAttribute('aria-label', 'Clear the scene');
  close.addEventListener('click', () => {
    onPick(null);
  });
  banner.replaceChildren(text, close);

  const setActive = (id: string | null) => {
    for (const [sid, b] of buttons) b.setAttribute('aria-pressed', String(sid === id));
    const scene = scenes.find((s) => s.id === id);
    banner.hidden = !scene;
    text.textContent = scene ? `${scene.title}: ${scene.caption}` : '';
  };
  setActive(null);
  return { setActive };
}

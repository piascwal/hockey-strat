import { cloneScenario, type Scenario } from '@hockey-strat/engine';
import { parseScenario } from './schema';

/** Export d'une stratégie en fichier .json (partage avec un autre coach / appareil). */
export async function exportScenario(s: Scenario): Promise<void> {
  const json = JSON.stringify(s, null, 2);
  const name = `${slug(s.title) || 'strategie'}.hockey.json`;
  const file = new File([json], name, { type: 'application/json' });
  const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean };
  if (nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: s.title });
      return;
    } catch {
      /* annulé : on retombe sur le téléchargement */
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function importScenarioFile(): Promise<Scenario[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.multiple = true;
    input.onchange = async () => {
      const out: Scenario[] = [];
      for (const f of Array.from(input.files ?? [])) {
        try {
          const data: unknown = JSON.parse(await f.text());
          const list = Array.isArray(data) ? data : [data];
          for (const item of list) {
            const s = parseScenario(item);
            if (s) out.push(cloneScenario(s, s.title));
          }
        } catch {
          /* fichier invalide ignoré */
        }
      }
      resolve(out);
    };
    input.click();
  });
}

function slug(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);
}

import { useEffect } from 'react';
import { Icon, type IconName } from '../../shared/ui/Icon';

export interface RadialItem {
  id: string;
  icon: IconName;
  label: string;
  danger?: boolean;
  on?: boolean;
  action(): void;
}

/**
 * Menu circulaire qui s'ouvre sous le doigt après un appui long.
 * Les bulles se répartissent autour du point et restent dans l'écran.
 */
export function RadialMenu({
  x,
  y,
  items,
  onClose,
}: {
  x: number;
  y: number;
  items: RadialItem[];
  onClose(): void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const n = items.length;
  const radius = n <= 4 ? 78 : n <= 6 ? 92 : n <= 8 ? 106 : 122;
  const pad = 42;
  // Recentre le menu s'il déborde de l'écran.
  const cx = Math.max(radius + pad - 10, Math.min(vw - radius - pad + 10, x));
  const cy = Math.max(radius + pad, Math.min(vh - radius - pad, y));

  return (
    <>
      <div className="radial-backdrop" onPointerDown={onClose} />
      <div className="radial-center" style={{ left: x, top: y }} />
      {items.map((item, i) => {
        const a = -Math.PI / 2 + (i / n) * Math.PI * 2;
        return (
          <button
            key={item.id}
            className={`radial-item ${item.danger ? 'danger' : ''} ${item.on ? 'on' : ''}`}
            style={{
              left: cx + Math.cos(a) * radius,
              top: cy + Math.sin(a) * radius,
              animationDelay: `${i * 12}ms`,
            }}
            onClick={() => {
              onClose();
              item.action();
            }}
          >
            <span className="bubble">
              <Icon name={item.icon} size={26} />
            </span>
            <span className="lbl">{item.label}</span>
          </button>
        );
      })}
    </>
  );
}

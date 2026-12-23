import { deriveStaleness } from '../../hooks/useSiteStaleness';
import { useTick } from '../../hooks/useTick';
import { useConnectionStore } from '../../stores/connection';
import { useStorageStore } from '../../stores/entities/storage';

/** Says where stock figures came from when they are not live; nothing when they are. */
export function StorageAge() {
  const source = useStorageStore((s) => s.dataSource);
  const lastUpdated = useStorageStore((s) => s.lastUpdated);
  const sessionStale = useConnectionStore((s) => s.sessionStale);
  useTick(30000);

  if (!source || lastUpdated === null) return null;
  // Live stock is pushed as it changes, so a quiet hour does not make it old.
  if (source === 'websocket' && !sessionStale) return null;
  const { text, colorClass } = deriveStaleness({ source, updatedAt: lastUpdated }, sessionStale);
  return <p className={`mb-2 text-[11px] ${colorClass}`}>{text}</p>;
}

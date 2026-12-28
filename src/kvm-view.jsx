import {t} from './i18n.mjs';
import React, { useEffect, useRef, useState } from 'react';
import { ScanLine } from 'lucide-react';

export function PictureSize({ value, onChange, disabled }) {
  return <label className="picture-size" title={t("Größe des KVM-Bildes. Die Geräteauflösung bleibt gleich.")}>
    <ScanLine size={15} aria-hidden="true" />
    <select aria-label={t("KVM-Bildgröße")} value={value} onChange={event => onChange(event.target.value)} disabled={disabled}>
      <option value="fit">{t("Einpassen")}</option>
      <option value="100">{t("Originalgröße (1:1)")}</option>
      <option value="125">Zoom 125 %</option>
      <option value="150">Zoom 150 %</option>
      <option value="200">Zoom 200 %</option>
    </select>
  </label>;
}

export function usePictureSize(size) {
  const viewport = useRef(null);
  const [mode, setMode] = useState('fit');
  const [available, setAvailable] = useState(null);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width > 0 && height > 0) setAvailable({ width, height });
    });
    observer.observe(viewport.current);
    return () => observer.disconnect();
  }, []);
  function changeMode(value) {
    viewport.current?.scrollTo(0, 0);
    setMode(value);
  }
  let style;
  if (size?.width && size.height) {
    if (mode === 'fit' && available) {
      const scale = Math.min(available.width / size.width, available.height / size.height);
      style = { width: size.width * scale, height: size.height * scale };
    } else if (mode !== 'fit') {
      const scale = Number(mode) / 100;
      style = {
        width: `calc(${size.width * scale}px / var(--ui-scale, 1))`,
        height: `calc(${size.height * scale}px / var(--ui-scale, 1))`
      };
    }
  }
  return { viewport, mode, changeMode, style };
}

import React, { useRef, useState } from 'react';
import { useMt } from '../i18n.js';
import * as ops from '../model/ops.js';
import { TextField, TextArea, SelectField, Section } from './fields.jsx';
import { importImage, IMAGE_ACCEPT } from './importImage.js';
import Icon from '../../../shared/ui/Icon.jsx';

const ACCENTS = ['#2457D6', '#0F766E', '#B45309', '#1B1F24'];

/** Manual settings shown in the Page tab when Cover is selected (handoff §1.3). */
export default function CoverSettings({ manual, apply, assetUrl }) {
  const mt = useMt();
  const file = useRef(null);
  const [logoError, setLogoError] = useState('');
  const set = (key) => (value) =>
    apply((m) => ops.updateManual(m, { [key]: value }), { coalesce: `manual:${key}` });
  const logo = manual.logoAssetId && assetUrl(manual.logoAssetId);
  const uploadLogo = async (blob) => {
    setLogoError('');
    try {
      const asset = await importImage(manual.id, blob);
      apply((m) => ops.updateManual(ops.addAsset(m, asset), { logoAssetId: asset.id }));
    } catch (error) {
      setLogoError(error.message);
    }
  };
  return (
    <>
      <Section title={mt('cover.document')}>
        <TextField label={mt('cover.product')} value={manual.product} onChange={set('product')} />
        <TextField label={mt('cover.title')} value={manual.title} onChange={set('title')} jp />
        <TextField
          label={mt('cover.subtitle')}
          value={manual.subtitle}
          onChange={set('subtitle')}
          jp
        />
        <TextArea
          label={mt('cover.intro')}
          value={manual.introText}
          onChange={set('introText')}
          rows={5}
          jp
        />
        <SelectField
          label={mt('cover.language')}
          value={manual.language}
          onChange={(v) => apply((m) => ops.updateManual(m, { language: v }))}
          options={['ja', 'en', 'vi'].map((l) => ({ value: l, label: mt('langName.' + l) }))}
        />
      </Section>
      <Section title={mt('cover.release')}>
        <div className="mc-fieldgrid">
          <TextField
            label={mt('cover.version')}
            value={manual.version}
            onChange={set('version')}
            placeholder="1.0.0"
          />
          <TextField
            label={mt('cover.releaseDate')}
            type="date"
            value={manual.releaseDate}
            onChange={set('releaseDate')}
          />
        </div>
        <TextField
          label={mt('cover.publisher')}
          value={manual.publisher}
          onChange={set('publisher')}
          jp
        />
      </Section>
      <Section title={mt('cover.branding')}>
        <div className="mc-field">
          <span className="mc-field__label">{mt('cover.logo')}</span>
          <div className="mc-logo">
            <div className="mc-logo__preview">
              {logo ? <img src={logo} alt="" /> : <span>—</span>}
            </div>
            <button
              type="button"
              className={logo ? 'mc-btn mc-btn--icon' : 'mc-btn mc-btn--sm'}
              aria-label={logo ? mt('cover.replaceLogo') : undefined}
              title={logo ? mt('cover.replaceLogo') : undefined}
              onClick={() => file.current?.click()}
            >
              <Icon type={logo ? 'replace' : 'image-plus'} size={16} strokeWidth={2} />
              {!logo && mt('cover.uploadLogo')}
            </button>
            {logo && (
              <button
                type="button"
                className="mc-btn mc-btn--icon"
                aria-label={mt('cover.removeLogo')}
                title={mt('cover.removeLogo')}
                onClick={() => apply((m) => ops.updateManual(m, { logoAssetId: null }))}
              >
                <Icon type="trash" size={16} strokeWidth={2} />
              </button>
            )}
            <input
              ref={file}
              type="file"
              accept={IMAGE_ACCEPT}
              hidden
              aria-label={mt('cover.logo')}
              onChange={(e) => {
                const picked = e.target.files?.[0];
                e.target.value = '';
                if (picked) uploadLogo(picked);
              }}
            />
          </div>
          {logoError && (
            <span className="mc-field__error" role="alert">
              {logoError}
            </span>
          )}
        </div>
        <div className="mc-field">
          <span className="mc-field__label" id="mc-accent-label">
            {mt('cover.accent')}
          </span>
          <div className="mc-swatches" role="radiogroup" aria-labelledby="mc-accent-label">
            {ACCENTS.map((color) => (
              <button
                key={color}
                type="button"
                role="radio"
                aria-checked={manual.accentColor.toUpperCase() === color}
                aria-label={color}
                className="mc-swatch"
                style={{ background: color }}
                onClick={() => apply((m) => ops.updateManual(m, { accentColor: color }))}
              />
            ))}
            <label className="mc-swatch mc-swatch--custom" title={mt('cover.customColor')}>
              <span className="mc-sr">{mt('cover.customColor')}</span>
              <input
                type="color"
                value={manual.accentColor}
                onChange={(e) =>
                  apply((m) => ops.updateManual(m, { accentColor: e.target.value.toUpperCase() }), {
                    coalesce: 'manual:accent',
                  })
                }
              />
            </label>
          </div>
        </div>
      </Section>
    </>
  );
}

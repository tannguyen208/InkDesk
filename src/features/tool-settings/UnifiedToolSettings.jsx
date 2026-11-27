import React from 'react';
import { flushSync } from 'react-dom';
import SettingsIcon from '../../shared/ui/SettingsIcon.jsx';
import CompactOptions from '../../shared/ui/CompactOptions.jsx';
import { actionLabel, capKeys, capLabel } from './settingsLabels.js';
import ListingInspector from './ToolSettingsInspector.jsx';
import { strokeRenderFactor, PEN_WIDTH_FACTOR } from '../drawing/strokeZoom.js';
import { getStrokeWidthByKey } from '@excalidraw/common';
import { t, useLanguage } from '../../shared/i18n/index.js';

// Arrowheads: none, arrow and circle first (the ones shown without "more").
const heads = [
  '',
  'arrow',
  'circle',
  ...capKeys.filter((key) => !['', 'arrow', 'circle'].includes(key)),
];
const color = (value) =>
  /^#[\da-f]{3}$/i.test(value || '')
    ? '#' +
      value
        .slice(1)
        .split('')
        .map((c) => c + c)
        .join('')
    : value;
function NativeSettings({ appState: state, app, elementsMap }) {
  useLanguage();
  const selected = Object.keys(state.selectedElementIds)
    .filter((id) => state.selectedElementIds[id])
    .map((id) => elementsMap.get(id))
    .filter(Boolean);
  const item = selected[0],
    tool = state.activeTool.type,
    // Laser pointer draws a fading native arrow from the same currentItem* state,
    // so it uses exactly the arrow settings panel.
    type = item?.type || (tool === 'laser' ? 'arrow' : tool);
  const text = type === 'text',
    arrow = ['arrow', 'line'].includes(type),
    fill = [
      'rectangle',
      'ellipse',
      'diamond',
      'line',
      'freedraw',
      'autoshape',
      'bucketfill',
    ].includes(type);
  const value = (key, current, fallback) => item?.[key] ?? state[current] ?? fallback;
  const stroke = item?.customData?.inkdesk?.stroke;
  const baseWidth = stroke?.baselineWidth || item?.strokeWidth;
  const widthKey =
    ['thin', 'medium', 'bold', 'extraBold'].find(
      (key) => getStrokeWidthByKey(type, key) === baseWidth,
    ) ||
    state.currentItemStrokeWidthKey ||
    'medium';
  const settings = {
    strokeColor: color(value('strokeColor', 'currentItemStrokeColor', '#e03131')),
    backgroundColor: color(
      tool === 'bucketfill'
        ? app.bucketFill.getBucketFillBackgroundColor(state.currentItemBackgroundColor)
        : value('backgroundColor', 'currentItemBackgroundColor', 'transparent'),
    ),
    fillStyle: value('fillStyle', 'currentItemFillStyle', 'solid'),
    strokeWidth: { thin: 1, medium: 2, bold: 4, extraBold: 6 }[widthKey],
    strokeStyle: value('strokeStyle', 'currentItemStrokeStyle', 'solid'),
    roughness: value('roughness', 'currentItemRoughness', 0),
    opacity: value('opacity', 'currentItemOpacity', 100),
    fontFamily: value('fontFamily', 'currentItemFontFamily', 2),
    fontSize: value('fontSize', 'currentItemFontSize', 14),
    textAlign: value('textAlign', 'currentItemTextAlign', 'left'),
    verticalAlign: value('verticalAlign', 'currentItemVerticalAlign', 'top'),
    width: 16,
    height: 16,
  };
  const execute = (name, data = null) => {
    const action = app.actionManager.actions[name];
    if (!action) return;
    // Native color/font actions take structured payloads, unlike scalar style actions.
    if (name === 'changeStrokeColor' || name === 'changeBackgroundColor') data = { color: data };
    else if (name === 'changeBucketFillBackgroundColor')
      data = { currentItemBackgroundColor: data };
    else if (name === 'changeFontFamily')
      data = { currentItemFontFamily: data, currentHoveredFontFamily: null };
    if (name === 'changeStrokeWidth') {
      const wrapped = {
        ...action,
        perform: (elements, currentState, value, instance) => {
          const result = action.perform(elements, currentState, value, instance);
          result.elements = result.elements.map((element) => {
            if (!currentState.selectedElementIds[element.id] || element.isDeleted) return element;
            const birth = element.customData?.inkdesk?.stroke?.zoom || 1,
              baseline = element.strokeWidth,
              pen = element.type === 'freedraw' ? PEN_WIDTH_FACTOR : 1;
            return {
              ...element,
              strokeWidth: baseline * pen * strokeRenderFactor(birth),
              customData: {
                ...element.customData,
                inkdesk: {
                  ...element.customData?.inkdesk,
                  stroke: {
                    ...element.customData?.inkdesk?.stroke,
                    zoom: birth,
                    baselineWidth: baseline,
                    detailScale: element.customData?.inkdesk?.stroke?.detailScale ?? 1,
                    pen,
                  },
                },
              },
            };
          });
          return result;
        },
      };
      app.actionManager.executeAction(wrapped, 'ui', data);
    } else app.actionManager.executeAction(action, 'ui', data);
  };
  const changes = {
    strokeColor: 'changeStrokeColor',
    backgroundColor:
      tool === 'bucketfill' ? 'changeBucketFillBackgroundColor' : 'changeBackgroundColor',
    fillStyle: 'changeFillStyle',
    strokeStyle: 'changeStrokeStyle',
    roughness: 'changeSloppiness',
    opacity: 'changeOpacity',
    fontFamily: 'changeFontFamily',
    fontSize: 'changeFontSize',
    textAlign: 'changeTextAlign',
    verticalAlign: 'changeVerticalAlign',
  };
  const change = (patch) => {
    // SDK actions return `{ ...appState, ... }` from the state they were given.
    // Commit each one before the next, otherwise a later action (e.g.
    // changeFillStyle after changeBackgroundColor) overwrites the earlier one
    // with stale appState.
    const run = (name, data) => flushSync(() => execute(name, data));
    for (const [key, val] of Object.entries(patch)) {
      if (key === 'strokeWidth')
        run('changeStrokeWidth', { 1: 'thin', 4: 'bold', 6: 'extraBold' }[val] || 'medium');
      else if (key === 'fillStyle' && val === 'none') run(changes.backgroundColor, 'transparent');
      else if (changes[key]) run(changes[key], val);
    }
  };
  // `iconPrefix` picks a glyph set independent of the (translated) label.
  const options = (label, current, list, onChange, iconPrefix = '') => (
    <fieldset>
      <legend>{label}</legend>
      <CompactOptions
        name={label}
        value={current}
        options={list.map((val) => ({
          value: val,
          label: actionLabel(val),
          icon: <SettingsIcon name={iconPrefix + val} />,
        }))}
        onChange={onChange}
      />
    </fieldset>
  );
  const actions = (label, list) => (
    <fieldset>
      <legend>{label}</legend>
      <CompactOptions
        name={label}
        options={list.map((name) => ({
          value: name,
          label: actionLabel(name),
          icon: <SettingsIcon name={name} />,
        }))}
        onChange={execute}
      />
    </fieldset>
  );
  const extra = (
    <>
      {['rectangle', 'diamond', 'line', 'arrow'].includes(type) &&
        options(
          t('field.edges'),
          item ? (item.roundness ? 'round' : 'sharp') : state.currentItemRoundness || 'sharp',
          ['sharp', 'round'],
          (val) => execute('changeRoundness', val),
        )}
      {type === 'arrow' &&
        options(
          t('field.arrowType'),
          item
            ? item.elbowed
              ? 'elbow'
              : item.roundness
                ? 'round'
                : 'sharp'
            : state.currentItemArrowType || 'sharp',
          ['sharp', 'round', 'elbow'],
          (val) => execute('changeArrowType', val),
          'arrow-',
        )}
      {type === 'freedraw' &&
        options(
          t('field.penMode'),
          item?.strokeOptions?.variability || state.currentItemStrokeVariability || 'variable',
          ['variable', 'constant'],
          (val) => execute('changeFreedrawMode', val),
        )}
      {arrow &&
        ['start', 'end'].map((position) => (
          <fieldset key={position}>
            <legend>{position === 'start' ? t('field.startCap') : t('field.endCap')}</legend>
            <CompactOptions
              name={position === 'start' ? t('field.startCap') : t('field.endCap')}
              className={position === 'start' ? 'start-cap' : ''}
              value={
                (item
                  ? item[position + 'Arrowhead']
                  : state[
                      position === 'start' ? 'currentItemStartArrowhead' : 'currentItemEndArrowhead'
                    ]) || ''
              }
              options={heads.map((key) => ({
                value: key,
                label: capLabel(key),
                icon: <SettingsIcon name={key} cap />,
              }))}
              onChange={(key) => execute('changeArrowhead', { position, type: key || null })}
            />
          </fieldset>
        ))}
      {selected.length > 1 &&
        actions(t('field.align'), [
          'alignLeft',
          'alignHorizontallyCentered',
          'alignRight',
          'alignTop',
          'alignVerticallyCentered',
          'alignBottom',
          ...(selected.length > 2 ? ['distributeHorizontally', 'distributeVertically'] : []),
        ])}
      {selected.length > 0 &&
        actions(t('field.actions'), [
          'duplicateSelection',
          'deleteSelectedElements',
          'group',
          'ungroup',
          'hyperlink',
          ...(type === 'image' ? ['cropEditor'] : []),
          ...(['line', 'arrow'].includes(type) ? ['toggleLinearEditor'] : []),
        ])}
    </>
  );
  return (
    <ListingInspector
      native
      tool={item?.type || (tool === 'custom' ? 'selection' : tool)}
      api={{ getAppState: () => state }}
      items={[]}
      settings={settings}
      sourceColor={settings.strokeColor}
      features={{
        strokeColor: tool !== 'bucketfill' && type !== 'image',
        backgroundColor: fill,
        fill,
        strokeWidth: !['image', 'text', 'frame'].includes(type),
        strokeStyle: !['image', 'text'].includes(type),
        sloppiness: !['image', 'text', 'frame'].includes(type),
        text,
        textAlign: text,
        opacity: true,
        layers: true,
      }}
      onSettingsChange={change}
      onLayer={(key, shift) =>
        execute(
          key === '['
            ? shift
              ? 'sendToBack'
              : 'sendBackward'
            : shift
              ? 'bringToFront'
              : 'bringForward',
        )
      }
      extraControls={extra}
    />
  );
}
window.__INKDESK_UNIFIED_TOOL_SETTINGS = (props) => <NativeSettings {...props} />;

import React from 'react';
import Icon from '../../../shared/ui/Icon.jsx';

// Manual CMS icons: thin wrappers over InkDesk's single icon set
// (src/shared/ui/Icon.jsx, Lucide geometry, ISC license) so the CMS, the
// Static editor and the overlay dock all draw the same glyphs. 2px stroke as
// in the Manual CMS design.
const make =
  (type, defaultSize = 15) =>
  ({ size = defaultSize } = {}) => <Icon type={type} size={size} strokeWidth={2} />;

export const PlusIcon = make('plus');
export const SearchIcon = make('search');
export const MoreIcon = make('more', 16);
export const UndoIcon = make('undo', 16);
export const RedoIcon = make('redo', 16);
export const CheckIcon = make('check', 14);
export const EyeIcon = make('eye');
export const DownloadIcon = make('download');
export const FileIcon = make('book', 14);
export const ListIcon = make('list', 14);
export const InfoIcon = make('info', 14);
export const PageIcon = make('file', 12);
export const AlertIcon = make('alert', 14);
export const CameraIcon = make('camera');
export const SparkIcon = make('sparkles');
export const LayoutIcon = make('layout');
export const ChevronIcon = ({ open = true, size = 12 }) => (
  <Icon type={open ? 'chevron-down' : 'chevron-right'} size={size} strokeWidth={2.4} />
);

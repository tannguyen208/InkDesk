import React from 'react';
import { t } from '../i18n/index.js';

export default class ErrorBoundary extends React.Component {
  state = { error: null };
  static getDerivedStateFromError(error) {
    return { error };
  }
  render() {
    return this.state.error ? (
      <div className="fatal">
        <h2>{t('fatal.title')}</h2>
        <p>{this.state.error.message}</p>
        <button onClick={() => location.reload()}>{t('fatal.retry')}</button>
      </div>
    ) : (
      this.props.children
    );
  }
}

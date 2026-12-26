import { icon } from './art.js'

export const esc = text => String(text ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char])
export const button = (action, body, style = '', value = '', extra = '') =>
  `<button type="button" class="lw-btn ${style}" data-lw="${action}" data-v="${esc(value)}" ${extra}>${body}</button>`
export const go = (page, label, style = 'lw-link') => button('go', label, style, page)
export const ask = (text, label = text, style = 'lw-chip') => button('ask', esc(label), style, text)
export const talk = (intent, label, value = '', style = 'lw-primary') => button('talk', label, style, intent + '|' + value)
export const arrow = icon('next', 16)
export const hint = text => '<p class="lw-hint">' + text + '</p>'
export const empty = text => '<div class="lw-empty">' + text + '</div>'
export const head = (title, action = '') => '<div class="lw-head"><h3>' + title + '</h3>' + action + '</div>'
export const lines = data => '<dl class="lw-lines">' + data.map(([label, value]) => '<div><dt>' + label + '</dt><dd>' + esc(value) + '</dd></div>').join('') + '</dl>'

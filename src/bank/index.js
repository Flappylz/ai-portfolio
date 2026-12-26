import './style.css'
import './mobile.css'
import './assistant.css'
import { mount } from './app.js'

export function mountBank(host, options = {}) {
  return mount(host, options)
}

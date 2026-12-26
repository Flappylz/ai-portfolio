import './foundation.css';
import './reading.css';
import { header, footer } from './site-frame.js';

const main = document.querySelector('#main-content');
main.insertAdjacentHTML('beforebegin', header(location.pathname.includes('/evidence/builder/') ? 'course' : 'projects', '../../'));
main.insertAdjacentHTML('afterend', footer('../../'));

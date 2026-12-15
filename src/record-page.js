import './styles.css';
import './portfolio.css';
import { header, footer } from './site-frame.js';

const main = document.querySelector('#main-content');
main.insertAdjacentHTML('beforebegin', header('projects', '../../'));
main.insertAdjacentHTML('afterend', footer('../../'));

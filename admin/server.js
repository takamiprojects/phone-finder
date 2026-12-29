require('dotenv').config();
const express = require('express');
const helmet = require('helmet');
const path = require('path');

const PORT = process.env.PORT || 3001;
const API_URL = process.env.API_URL || 'http://localhost:4000';
const app = express();
app.disable('x-powered-by');
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", 'https://fonts.googleapis.com'],
      styleSrcAttr: ["'unsafe-inline'"],
      fontSrc: ['https://fonts.gstatic.com'],
      connectSrc: ["'self'", API_URL],
      imgSrc: ["'self'", 'data:'],
      upgradeInsecureRequests: null
    }
  }
}));

app.get('/config.js', (req, res) => res.type('js').send(`window.API_URL=${JSON.stringify(API_URL)};`));
app.get('/vendor/axios.min.js', (req, res) =>
  res.sendFile(path.join(path.dirname(require.resolve('axios/package.json')), 'dist/axios.min.js')));
app.use(express.static(path.join(__dirname, 'dist')));
app.use(express.static(path.join(__dirname, 'public')));

app.listen(PORT, () => console.log(`لوحة الأدمن على http://localhost:${PORT}`));

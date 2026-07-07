const API_URL = '/chat';

let conversationHistory = [];  
let isLoading = false;

const userInput         = document.getElementById('userInput');
const sendBtn           = document.getElementById('sendBtn');
const messagesList      = document.getElementById('messagesList');
const messagesContainer = document.getElementById('messagesContainer');
const welcomeScreen     = document.getElementById('welcomeScreen');
const statusDot         = document.getElementById('statusDot');
const statusText        = document.getElementById('statusText');
const clearBtn          = document.getElementById('clearBtn');
const newChatBtn        = document.getElementById('newChatBtn');
const sidebarToggle     = document.getElementById('sidebarToggle');
const sidebar           = document.getElementById('sidebar');

(function buildStars() {
  const container = document.getElementById('stars');
  for (let i = 0; i < 90; i++) {
    const star = document.createElement('div');
    star.className = 'star';
    const size = Math.random() * 2.5 + 0.5;
    star.style.cssText = `
      width:  ${size}px;
      height: ${size}px;
      top:    ${Math.random() * 100}%;
      left:   ${Math.random() * 100}%;
      --tw-dur:   ${(Math.random() * 3 + 2).toFixed(1)}s;
      --tw-delay: ${(Math.random() * 4).toFixed(1)}s;
      --tw-op:    ${(Math.random() * 0.5 + 0.1).toFixed(2)};
    `;
    container.appendChild(star);
  }
})();

userInput.addEventListener('input', () => {
  userInput.style.height = 'auto';
  userInput.style.height = Math.min(userInput.scrollHeight, 140) + 'px';
  sendBtn.disabled = userInput.value.trim() === '' || isLoading;
});

userInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    if (!sendBtn.disabled) handleSend();
  }
});

sendBtn.addEventListener('click', handleSend);

document.querySelectorAll('.chip, .example-pill').forEach(el => {
  el.addEventListener('click', () => {
    const msg = el.dataset.msg;
    if (msg) triggerMessage(msg);
  });
});

const overlay = document.createElement('div');
overlay.className = 'sidebar-overlay';
document.body.appendChild(overlay);

sidebarToggle.addEventListener('click', () => {
  const isCollapsed = sidebar.classList.contains('collapsed');
  if (isCollapsed) {
    sidebar.classList.remove('collapsed');
    
    if (window.innerWidth <= 768) sidebar.classList.add('mobile-open');
    overlay.classList.toggle('visible', window.innerWidth <= 768);
  } else {
    sidebar.classList.add('collapsed');
    sidebar.classList.remove('mobile-open');
    overlay.classList.remove('visible');
  }
});

overlay.addEventListener('click', () => {
  sidebar.classList.add('collapsed');
  sidebar.classList.remove('mobile-open');
  overlay.classList.remove('visible');
});

function resetChat() {
  conversationHistory = [];
  messagesList.innerHTML = '';
  welcomeScreen.style.display = 'flex';
  setStatus('online');
}
clearBtn.addEventListener('click', () => {
  if (conversationHistory.length === 0) return; 
  resetChat();
});
newChatBtn.addEventListener('click', () => {
  resetChat();
  sidebar.classList.add('collapsed');
  overlay.classList.remove('visible');
});

function triggerMessage(text) {
  userInput.value = text;
  userInput.style.height = 'auto';
  sendBtn.disabled = false;
  handleSend();
}

async function handleSend() {
  const text = userInput.value.trim();
  if (!text || isLoading) return;

  welcomeScreen.style.display = 'none';
  userInput.value = '';
  userInput.style.height = 'auto';
  sendBtn.disabled = true;
  isLoading = true;

  appendMessage('user', text);
  conversationHistory.push({ role: 'user', content: text });

  const typingId = appendTyping();
  setStatus('loading');

  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: text,
        history: conversationHistory.slice(0, -1),  
      }),
    });

    removeTyping(typingId);

    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: 'Server error' }));
      appendMessage('ai', err.error || 'Something went wrong.', null, true);
      setStatus('online');
      isLoading = false;
      sendBtn.disabled = userInput.value.trim() === '';
      return;
    }

    const data = await res.json();
    conversationHistory.push({ role: 'assistant', content: data.reply });

    appendMessage('ai', data.reply, data.weather_card);
    setStatus('online');

  } catch (err) {
    removeTyping(typingId);
    appendMessage('ai', `⚡ Could not reach the server. Make sure the Flask backend is running.\n\n${err.message}`, null, true);
    setStatus('online');
  }

  isLoading = false;
  sendBtn.disabled = userInput.value.trim() === '';
  scrollToBottom();
}

function appendMessage(role, text, weatherCard = null, isError = false) {
  const row = document.createElement('div');
  row.className = `message-row ${role}`;

  const avatar = document.createElement('div');
  avatar.className = `avatar ${role}`;
  avatar.textContent = role === 'ai' ? '🌤' : '👤';

  const wrap = document.createElement('div');
  wrap.className = 'bubble-wrap';

  const bubble = document.createElement('div');
  bubble.className = `bubble ${role}${isError ? ' error' : ''}`;
  bubble.textContent = text;

  wrap.appendChild(bubble);

  if (weatherCard && role === 'ai') {
    wrap.appendChild(buildWeatherCard(weatherCard));
  }

  const time = document.createElement('div');
  time.className = 'msg-time';
  time.textContent = now();
  wrap.appendChild(time);

  if (role === 'ai') {
    row.appendChild(avatar);
    row.appendChild(wrap);
  } else {
    row.appendChild(wrap);
    row.appendChild(avatar);
  }

  messagesList.appendChild(row);
  scrollToBottom();
}

function buildWeatherCard(w) {
  const icon = getWeatherEmoji(w.icon, w.description);

  const card = document.createElement('div');
  card.className = 'weather-card';
  card.innerHTML = `
    <div class="wc-top">
      <div class="wc-location">
        <div class="wc-city">${w.location}</div>
        <div class="wc-country">${w.country}</div>
      </div>
      <div class="wc-icon">${icon}</div>
    </div>
    <div class="wc-temp-row">
      <div class="wc-temp">${Math.round(w.temperature)}</div>
      <div class="wc-unit">°C</div>
    </div>
    <div class="wc-desc">${w.description}</div>
    <div class="wc-divider"></div>
    <div class="wc-stats">
      <div class="wc-stat">
        <span class="wc-stat-icon">🌡️</span>
        <span class="wc-stat-label">Feels Like</span>
        <span class="wc-stat-value">${Math.round(w.feels_like)}°C</span>
      </div>
      <div class="wc-stat">
        <span class="wc-stat-icon">💧</span>
        <span class="wc-stat-label">Humidity</span>
        <span class="wc-stat-value">${w.humidity}%</span>
      </div>
      <div class="wc-stat">
        <span class="wc-stat-icon">💨</span>
        <span class="wc-stat-label">Wind</span>
        <span class="wc-stat-value">${w.wind_speed} m/s</span>
      </div>
    </div>
  `;
  return card;
}

function getWeatherEmoji(iconCode, description) {
  const d = (description || '').toLowerCase();
  if (d.includes('thunder'))   return '⛈️';
  if (d.includes('drizzle'))   return '🌦️';
  if (d.includes('rain'))      return '🌧️';
  if (d.includes('snow'))      return '❄️';
  if (d.includes('mist') || d.includes('fog') || d.includes('haze')) return '🌫️';
  if (d.includes('clear'))     return iconCode?.includes('n') ? '🌙' : '☀️';
  if (d.includes('cloud'))     return '☁️';
  if (d.includes('tornado'))   return '🌪️';
  return '🌤️';
}

let typingCounter = 0;

function appendTyping() {
  const id = `typing-${++typingCounter}`;
  const row = document.createElement('div');
  row.className = 'message-row ai';
  row.id = id;

  const avatar = document.createElement('div');
  avatar.className = 'avatar ai';
  avatar.textContent = '🌤';

  const indicator = document.createElement('div');
  indicator.className = 'typing-indicator';
  indicator.innerHTML = `
    <div class="typing-dot"></div>
    <div class="typing-dot"></div>
    <div class="typing-dot"></div>
  `;

  row.appendChild(avatar);
  row.appendChild(indicator);
  messagesList.appendChild(row);
  scrollToBottom();
  return id;
}

function removeTyping(id) {
  const el = document.getElementById(id);
  if (el) el.remove();
}

function scrollToBottom() {
  requestAnimationFrame(() => {
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
  });
}

function now() {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function setStatus(state) {
  if (state === 'loading') {
    statusDot.className = 'status-dot loading';
    statusText.textContent = 'Fetching weather…';
  } else {
    statusDot.className = 'status-dot';
    statusText.textContent = 'Online — Ask me about the weather anywhere';
  }
}

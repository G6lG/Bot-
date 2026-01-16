// ============ URL Validation & Source Detection ============
const sourcePatterns = {
    youtube: {
        pattern: /(youtu\.be|youtube\.com)/i,
        name: 'YouTube',
        api: 'youtube',
        downloadable: false,
        note: 'Скачивание доступно только через официальный YouTube Premium или у правообладателя.'
    },
    spotify: {
        pattern: /spotify\.com/i,
        name: 'Spotify',
        api: 'spotify',
        downloadable: false,
        note: 'Контент Spotify защищён DRM. Скачивание доступно только для Spotify Premium пользователей в приложении.'
    },
    archive: {
        pattern: /archive\.org/i,
        name: 'Internet Archive',
        api: 'archive',
        downloadable: true,
        note: 'Internet Archive предоставляет контент в public domain или с открытой лицензией. Скачивание разрешено!'
    },
    podcast: {
        pattern: /(podcast\.apple|podcasts\.google|podcastaddict|podbay)/i,
        name: 'Podcasts',
        api: 'rss',
        downloadable: false,
        note: 'Некоторые подкасты разрешают скачивание через RSS. Проверьте условия лицензии.'
    },
    soundcloud: {
        pattern: /soundcloud\.com/i,
        name: 'SoundCloud',
        api: 'soundcloud',
        downloadable: false,
        note: 'SoundCloud требует разрешения правообладателя. Скачивание возможно только для разрешённого контента.'
    },
    bandcamp: {
        pattern: /bandcamp\.com/i,
        name: 'Bandcamp',
        api: 'bandcamp',
        downloadable: true,
        note: 'Многие песни на Bandcamp доступны для скачивания с разрешения артиста!'
    },
    general: {
        pattern: /https?:\/\/.+/i,
        name: 'Прямая ссылка',
        api: 'direct',
        downloadable: false,
        note: 'Скачивание зависит от лицензии контента.'
    }
};

function detectSource(url) {
    for (const [key, source] of Object.entries(sourcePatterns)) {
        if (source.pattern.test(url)) {
            return source;
        }
    }
    return null;
}

function isValidUrl(string) {
    try {
        new URL(string);
        return true;
    } catch (_) {
        return false;
    }
}

// ============ oEmbed & Metadata Fetching ============
const oEmbedProviders = {
    youtube: 'https://www.youtube.com/oembed?url={url}&format=json',
    vimeo: 'https://vimeo.com/api/oembed.json?url={url}',
    spotify: 'https://open.spotify.com/oembed?url={url}',
};

async function fetchMetadata(url, source) {
    // Try oEmbed first
    if (source.api === 'youtube') {
        try {
            const response = await fetch(`https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`);
            if (response.ok) {
                const data = await response.json();
                return {
                    title: data.title,
                    provider: data.provider_name,
                    duration: extractYouTubeDuration(url),
                    thumbnail: data.thumbnail_url
                };
            }
        } catch (e) {
            console.log('oEmbed fetch failed:', e);
        }
    }

    // Fallback for other sources
    return {
        title: 'Не удалось загрузить название',
        provider: source.name,
        duration: '—',
        thumbnail: null
    };
}

function extractYouTubeDuration(url) {
    // Extract video ID
    let videoId = null;
    const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|\&v=)([^#\&\?]*).*/;
    const match = url.match(regExp);
    if (match && match[2].length === 11) {
        videoId = match[2];
    }

    if (videoId) {
        // Note: We can't get duration without API key, so we'll return placeholder
        return 'Откройте видео для информации о длительности';
    }
    return '—';
}

// ============ Local Storage Management ============
const StorageManager = {
    historyKey: 'audioLibrary_history',
    
    getHistory() {
        const stored = localStorage.getItem(this.historyKey);
        return stored ? JSON.parse(stored) : [];
    },

    addToHistory(item) {
        const history = this.getHistory();
        // Remove duplicate if exists
        const filtered = history.filter(h => h.url !== item.url);
        // Add new item to the beginning
        const updated = [item, ...filtered].slice(0, 20); // Keep last 20
        localStorage.setItem(this.historyKey, JSON.stringify(updated));
        renderHistory();
    },

    removeFromHistory(url) {
        const history = this.getHistory();
        const updated = history.filter(h => h.url !== url);
        localStorage.setItem(this.historyKey, JSON.stringify(updated));
        renderHistory();
    },

    clearHistory() {
        localStorage.removeItem(this.historyKey);
        renderHistory();
    }
};

// ============ UI Rendering ============
function showError(message) {
    const errorEl = document.getElementById('errorMessage');
    errorEl.textContent = message;
    errorEl.classList.add('show');
    setTimeout(() => {
        errorEl.classList.remove('show');
    }, 5000);
}

function showToast(message) {
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.textContent = message;
    document.body.appendChild(toast);
    
    setTimeout(() => {
        toast.style.animation = 'slideUp 0.3s ease reverse';
        setTimeout(() => toast.remove(), 300);
    }, 3000);
}

function renderMetadata(metadata, source, url) {
    const section = document.getElementById('metadataSection');
    
    document.getElementById('metadataTitle').textContent = metadata.title;
    document.getElementById('metadataSource').textContent = source.name;
    document.getElementById('metadataDuration').textContent = metadata.duration;
    document.getElementById('metadataProvider').textContent = metadata.provider || source.name;
    document.getElementById('metadataStatus').textContent = source.downloadable ? 
        '✓ Скачивание разрешено' : 
        '⚠️ Скачивание ограничено';
    document.getElementById('metadataStatus').className = source.downloadable ? 
        'status-legal' : 
        'status-warning';
    
    // Legal note
    const legalNote = document.getElementById('legalNote');
    legalNote.innerHTML = `<strong>ℹ️ Информация о лицензии:</strong><br>${source.note}`;
    
    // Show/hide download button
    const downloadBtn = document.getElementById('downloadBtn');
    if (source.downloadable) {
        downloadBtn.classList.remove('hidden');
    } else {
        downloadBtn.classList.add('hidden');
    }
    
    // Set open button link
    document.getElementById('openBtn').onclick = () => {
        window.open(url, '_blank');
    };
    
    // Set download button
    if (source.downloadable) {
        document.getElementById('downloadBtn').onclick = () => {
            downloadFile(url, metadata.title);
        };
    }
    
    // Show section
    section.classList.remove('hidden');
}

function renderHistory() {
    const historyList = document.getElementById('historyList');
    const history = StorageManager.getHistory();
    
    if (history.length === 0) {
        historyList.innerHTML = '<p class="empty-state">История пуста. Добавьте первую ссылку!</p>';
        historyList.className = 'history-list empty';
        return;
    }

    historyList.className = 'history-list';
    historyList.innerHTML = history.map(item => `
        <div class="history-item">
            <div class="history-item-title">${escapeHtml(item.title)}</div>
            <div class="history-item-source">${item.source}</div>
            <div class="history-item-actions">
                <button class="btn btn-info" onclick="copyToClipboard('${escapeHtml(item.url)}')">📋 Копия</button>
                <button class="btn btn-info" onclick="openHistoryItem('${escapeHtml(item.url)}')">🔗 Открыть</button>
                <button class="btn btn-secondary" onclick="deleteHistoryItem('${escapeHtml(item.url)}')">🗑️ Удалить</button>
            </div>
        </div>
    `).join('');
}

function escapeHtml(text) {
    const map = {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#039;'
    };
    return text.replace(/[&<>"']/g, m => map[m]);
}

function copyToClipboard(url) {
    navigator.clipboard.writeText(url).then(() => {
        showToast('✓ Ссылка скопирована!');
    });
}

function openHistoryItem(url) {
    window.open(url, '_blank');
}

function deleteHistoryItem(url) {
    StorageManager.removeFromHistory(url);
    showToast('✓ Удалено из истории');
}

// ============ File Download ============
function downloadFile(url, filename) {
    // CORS-friendly download using a simple approach
    const link = document.createElement('a');
    link.href = url;
    link.download = filename || 'audio';
    document.body.appendChild(link);
    
    try {
        link.click();
        showToast('✓ Скачивание началось!');
    } catch (e) {
        showError('Не удалось скачать файл. Откройте ссылку напрямую.');
        window.open(url, '_blank');
    } finally {
        document.body.removeChild(link);
    }
}

// ============ Event Listeners ============
document.getElementById('validateBtn').addEventListener('click', async function() {
    const url = document.getElementById('urlInput').value.trim();
    
    // Validation
    if (!url) {
        showError('Пожалуйста, введите ссылку');
        return;
    }

    // Add protocol if missing
    let fullUrl = url;
    if (!url.match(/^https?:\/\//)) {
        fullUrl = 'https://' + url;
    }

    if (!isValidUrl(fullUrl)) {
        showError('Пожалуйста, введите корректную URL ссылку');
        return;
    }

    // Detect source
    const source = detectSource(fullUrl);
    if (!source) {
        showError('Платформа не распознана. Попробуйте другую ссылку');
        return;
    }

    // Fetch metadata
    this.textContent = '⏳ Загрузка...';
    this.disabled = true;

    try {
        const metadata = await fetchMetadata(fullUrl, source);
        renderMetadata(metadata, source, fullUrl);
        
        // Auto-save to history
        StorageManager.addToHistory({
            url: fullUrl,
            title: metadata.title,
            source: source.name,
            timestamp: new Date().toLocaleString('ru-RU')
        });

        document.getElementById('saveBtn').onclick = () => {
            StorageManager.addToHistory({
                url: fullUrl,
                title: metadata.title,
                source: source.name,
                timestamp: new Date().toLocaleString('ru-RU')
            });
            showToast('✓ Добавлено в список!');
        };

    } catch (error) {
        console.error('Error:', error);
        showError('Не удалось загрузить информацию. Проверьте ссылку.');
    } finally {
        this.textContent = '✓ Проверить';
        this.disabled = false;
    }
});

document.getElementById('urlInput').addEventListener('keypress', function(e) {
    if (e.key === 'Enter') {
        document.getElementById('validateBtn').click();
    }
});

document.getElementById('clearHistoryBtn').addEventListener('click', function() {
    if (confirm('Вы уверены? Это удалит всю историю.')) {
        StorageManager.clearHistory();
        showToast('✓ История очищена');
    }
});

// ============ Initialize ============
document.addEventListener('DOMContentLoaded', function() {
    renderHistory();
    
    // Add some smooth scroll behavior
    document.documentElement.style.scrollBehavior = 'smooth';
});

// Easter egg: Check for common audio extraction tools
console.log('%c🎧 AudioLibrary v1.0', 'color: #667eea; font-size: 16px; font-weight: bold;');
console.log('%cОсторожно! Не используйте инструменты, которые нарушают авторские права или условия обслуживания платформ.', 'color: #ef4444; font-weight: bold;');

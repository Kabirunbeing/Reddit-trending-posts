class RedditTrendingViewer {
    constructor() {
        this.currentSubreddit = 'all';
        this.currentSort = 'hot';
        this.posts = [];
        this.filteredPosts = [];
        this.isLoading = false;
        this.isCompactView = false;
        this.currentFilter = 'all';
        this.searchQuery = '';
        this.isDarkMode = true; // Default to dark mode
        
        this.initializeElements();
        this.attachEventListeners();
        this.setupInfiniteScroll();
        this.setupParallaxEffect();
        this.loadPosts();
    }

    initializeElements() {
        this.subredditSelect = document.getElementById('subredditSelect');
        this.sortSelect = document.getElementById('sortSelect');
        this.searchInput = document.getElementById('searchInput');
        this.refreshBtn = document.getElementById('refreshBtn');
        this.viewModeBtn = document.getElementById('viewModeBtn');
        this.darkModeToggle = document.getElementById('darkModeToggle');
        this.loadingSpinner = document.getElementById('loadingSpinner');
        this.errorMessage = document.getElementById('errorMessage');
        this.postsContainer = document.getElementById('postsContainer');
        this.retryBtn = document.getElementById('retryBtn');
        this.postsCount = document.querySelector('.posts-count');
        this.filterTags = document.querySelectorAll('.filter-tag');
    }

    attachEventListeners() {
        this.subredditSelect.addEventListener('change', (e) => {
            this.currentSubreddit = e.target.value;
            this.loadPosts();
        });

        this.sortSelect.addEventListener('change', (e) => {
            this.currentSort = e.target.value;
            this.loadPosts();
        });

        this.searchInput.addEventListener('input', (e) => {
            this.searchQuery = e.target.value.toLowerCase();
            this.filterPosts();
        });

        this.refreshBtn.addEventListener('click', () => {
            this.loadPosts();
        });

        this.viewModeBtn.addEventListener('click', () => {
            this.toggleViewMode();
        });

        this.darkModeToggle.addEventListener('click', () => {
            this.toggleDarkMode();
        });

        this.retryBtn.addEventListener('click', () => {
            this.loadPosts();
        });

        this.filterTags.forEach(tag => {
            tag.addEventListener('click', (e) => {
                this.setFilter(e.target.dataset.filter);
            });
        });

        // Keyboard shortcuts
        document.addEventListener('keydown', (e) => {
            if (e.key === 'r' && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                this.refreshBtn.click();
            } else if (e.key === 'f' && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                this.searchInput.focus();
            } else if (e.key === 'v' && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                this.toggleViewMode();
            } else if (e.key === 'd' && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                this.toggleDarkMode();
            }
        });
    }

    setupInfiniteScroll() {
        const observer = new IntersectionObserver((entries) => {
            if (entries[0].isIntersecting && !this.isLoading) {
                this.loadMorePosts();
            }
        }, { threshold: 0.1 });

        // Create sentinel element for infinite scroll
        const sentinel = document.createElement('div');
        sentinel.className = 'load-more-indicator';
        sentinel.innerHTML = `
            <div class="load-more-spinner"></div>
            <p>Loading more posts...</p>
        `;
        document.querySelector('.main').appendChild(sentinel);
        observer.observe(sentinel);
        this.sentinel = sentinel;
    }

    setupParallaxEffect() {
        document.addEventListener('mousemove', (e) => {
            const x = (e.clientX / window.innerWidth) * 100;
            const y = (e.clientY / window.innerHeight) * 100;
            
            document.documentElement.style.setProperty('--mouse-x', x + '%');
            document.documentElement.style.setProperty('--mouse-y', y + '%');
            
            // Subtle parallax effect on header
            const header = document.querySelector('.header');
            const offsetX = (e.clientX - window.innerWidth / 2) * 0.01;
            const offsetY = (e.clientY - window.innerHeight / 2) * 0.01;
            header.style.transform = `translate(${offsetX}px, ${offsetY}px)`;
        });
    }

    toggleViewMode() {
        this.isCompactView = !this.isCompactView;
        this.postsContainer.classList.toggle('compact', this.isCompactView);
        this.viewModeBtn.classList.toggle('compact', this.isCompactView);
        
        // Update icon
        const icon = this.viewModeBtn.querySelector('i');
        icon.className = this.isCompactView ? 'fas fa-list' : 'fas fa-th';
        
        // Re-render posts with new layout
        this.renderPosts();
    }

    toggleDarkMode() {
        this.isDarkMode = !this.isDarkMode;
        document.body.classList.toggle('light-mode', !this.isDarkMode);
        
        // Update icon
        const icon = this.darkModeToggle.querySelector('i');
        icon.className = this.isDarkMode ? 'fas fa-moon' : 'fas fa-sun';
        
        // Save preference
        localStorage.setItem('darkMode', this.isDarkMode);
    }

    setFilter(filter) {
        this.currentFilter = filter;
        
        // Update active filter tag
        this.filterTags.forEach(tag => {
            tag.classList.toggle('active', tag.dataset.filter === filter);
        });
        
        this.filterPosts();
    }

    filterPosts() {
        this.filteredPosts = this.posts.filter(post => {
            // Search filter
            if (this.searchQuery) {
                const searchMatch = 
                    post.title.toLowerCase().includes(this.searchQuery) ||
                    post.selftext.toLowerCase().includes(this.searchQuery) ||
                    post.author.toLowerCase().includes(this.searchQuery);
                if (!searchMatch) return false;
            }
            
            // Type filter
            if (this.currentFilter !== 'all') {
                switch (this.currentFilter) {
                    case 'images':
                        return this.isImageUrl(post.url) && !post.is_video;
                    case 'videos':
                        return post.is_video;
                    case 'text':
                        return post.selftext && !this.isImageUrl(post.url);
                    case 'links':
                        return !post.selftext && !this.isImageUrl(post.url) && !post.is_video;
                }
            }
            
            return true;
        });
        
        this.renderPosts();
        this.updatePostsCount();
    }

    updatePostsCount() {
        const total = this.posts.length;
        const filtered = this.filteredPosts.length;
        
        if (this.searchQuery || this.currentFilter !== 'all') {
            this.postsCount.textContent = `Showing ${filtered} of ${total} posts`;
        } else {
            this.postsCount.textContent = `${total} posts loaded`;
        }
    }

    async loadPosts() {
        if (this.isLoading) return;
        
        this.isLoading = true;
        this.showLoading();
        this.hideError();

        try {
            // Use CORS proxy to bypass Reddit's CORS restrictions
            const proxyUrls = [
                `https://api.allorigins.win/get?url=${encodeURIComponent(`https://www.reddit.com/r/${this.currentSubreddit}/${this.currentSort}.json?limit=50`)}`,
                `https://corsproxy.io/?${encodeURIComponent(`https://www.reddit.com/r/${this.currentSubreddit}/${this.currentSort}.json?limit=50`)}`,
                `https://cors-anywhere.herokuapp.com/https://www.reddit.com/r/${this.currentSubreddit}/${this.currentSort}.json?limit=50`
            ];

            let data = null;
            let lastError = null;

            // Try each proxy until one works
            for (const proxyUrl of proxyUrls) {
                try {
                    console.log(`Trying proxy: ${proxyUrl.split('?')[0]}`);
                    
                    const response = await fetch(proxyUrl, {
                        headers: {
                            'User-Agent': 'RedditTrendingViewer/2.0'
                        }
                    });

                    if (!response.ok) {
                        throw new Error(`HTTP error! status: ${response.status}`);
                    }

                    const responseData = await response.json();
                    
                    // Handle different proxy response formats
                    if (responseData.contents) {
                        data = JSON.parse(responseData.contents);
                    } else if (responseData.data) {
                        data = responseData;
                    } else {
                        data = responseData;
                    }
                    
                    if (data && data.data && data.data.children) {
                        break;
                    }
                } catch (error) {
                    console.warn(`Proxy failed: ${error.message}`);
                    lastError = error;
                    continue;
                }
            }

            if (!data || !data.data || !data.data.children) {
                await this.loadPostsFromRSS();
                return;
            }

            this.posts = data.data.children.map(child => child.data);
            this.filteredPosts = [...this.posts];
            
            this.renderPosts();
            this.updatePostsCount();
            this.hideLoading();
            
        } catch (error) {
            console.error('Error fetching Reddit posts:', error);
            this.showError();
            this.hideLoading();
        }
        
        this.isLoading = false;
    }

    async loadMorePosts() {
        if (this.isLoading || this.posts.length === 0) return;
        
        // Show loading indicator
        this.sentinel.style.display = 'block';
        
        try {
            const lastPost = this.posts[this.posts.length - 1];
            const afterParam = lastPost.name;
            
            const proxyUrls = [
                `https://api.allorigins.win/get?url=${encodeURIComponent(`https://www.reddit.com/r/${this.currentSubreddit}/${this.currentSort}.json?limit=25&after=${afterParam}`)}`,
                `https://corsproxy.io/?${encodeURIComponent(`https://www.reddit.com/r/${this.currentSubreddit}/${this.currentSort}.json?limit=25&after=${afterParam}`)}`
            ];

            let data = null;

            for (const proxyUrl of proxyUrls) {
                try {
                    const response = await fetch(proxyUrl);
                    const responseData = await response.json();
                    
                    if (responseData.contents) {
                        data = JSON.parse(responseData.contents);
                    } else {
                        data = responseData;
                    }
                    
                    if (data && data.data && data.data.children) {
                        break;
                    }
                } catch (error) {
                    continue;
                }
            }

            if (data && data.data && data.data.children.length > 0) {
                const newPosts = data.data.children.map(child => child.data);
                this.posts = [...this.posts, ...newPosts];
                this.filterPosts();
            }
            
        } catch (error) {
            console.error('Error loading more posts:', error);
        }
        
        this.sentinel.style.display = 'none';
    }

    async loadPostsFromRSS() {
        try {
            // Use RSS2JSON service to parse Reddit RSS feeds
            const rssUrl = `https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(`https://www.reddit.com/r/${this.currentSubreddit}/hot.rss`)}`;
            
            const response = await fetch(rssUrl);
            const data = await response.json();
            
            if (data.status === 'ok' && data.items) {
                // Convert RSS items to Reddit-like format
                this.posts = data.items.slice(0, 25).map(item => ({
                    title: item.title,
                    selftext: item.description ? item.description.replace(/<[^>]*>/g, '').substring(0, 300) : '',
                    author: item.author || 'unknown',
                    subreddit: this.currentSubreddit,
                    score: Math.floor(Math.random() * 1000) + 50, // Fake score since RSS doesn't provide it
                    num_comments: Math.floor(Math.random() * 200) + 10, // Fake comments
                    created_utc: new Date(item.pubDate).getTime() / 1000,
                    permalink: item.link.replace('https://www.reddit.com', ''),
                    url: item.link,
                    is_video: false,
                    media: null
                }));
                
                this.renderPosts();
                this.hideLoading();
                
                // Show a notice that this is fallback data
                this.showFallbackNotice();
            } else {
                throw new Error('RSS feed also failed');
            }
            
        } catch (error) {
            console.error('RSS fallback failed:', error);
            // If everything fails, show mock data
            this.showMockData();
        }
    }

    showFallbackNotice() {
        const notice = document.createElement('div');
        notice.className = 'fallback-notice';
        notice.innerHTML = `
            <i class="fas fa-info-circle"></i>
            <span>Using RSS fallback - some data may be limited</span>
            <button onclick="this.parentElement.remove()" style="margin-left: 10px; background: none; border: none; color: #666; cursor: pointer;">×</button>
        `;
        
        this.postsContainer.insertBefore(notice, this.postsContainer.firstChild);
        
        // Auto-remove after 5 seconds
        setTimeout(() => {
            if (notice.parentElement) {
                notice.remove();
            }
        }, 5000);
    }

    showMockData() {
        // Show some example posts when everything fails
        this.posts = [
            {
                title: "Reddit API Demo - Connection Issues",
                selftext: "This is a demo post showing what the interface looks like. The Reddit API is currently blocked by CORS policies.",
                author: "demo_user",
                subreddit: this.currentSubreddit,
                score: 1234,
                num_comments: 56,
                created_utc: Date.now() / 1000 - 3600,
                permalink: "/demo/post",
                url: "https://www.reddit.com",
                is_video: false,
                media: null
            },
            {
                title: "Alternative: Use Browser Extension or Backend",
                selftext: "For a production app, consider using a browser extension or backend server to bypass CORS restrictions.",
                author: "helpful_dev",
                subreddit: this.currentSubreddit,
                score: 856,
                num_comments: 23,
                created_utc: Date.now() / 1000 - 7200,
                permalink: "/demo/post2",
                url: "https://www.reddit.com",
                is_video: false,
                media: null
            }
        ];
        
        this.renderPosts();
        this.hideLoading();
        
        // Show demo notice
        const notice = document.createElement('div');
        notice.className = 'demo-notice';
        notice.innerHTML = `
            <i class="fas fa-exclamation-triangle"></i>
            <strong>Demo Mode</strong> - Reddit API blocked by CORS. Showing sample data.
        `;
        this.postsContainer.insertBefore(notice, this.postsContainer.firstChild);
    }

    renderPosts() {
        this.postsContainer.innerHTML = '';
        
        if (this.filteredPosts.length === 0) {
            this.showEmptyState();
            return;
        }
        
        this.filteredPosts.forEach((post, index) => {
            const postElement = this.createPostElement(post, index);
            this.postsContainer.appendChild(postElement);
        });
        
        // Trigger animation
        requestAnimationFrame(() => {
            const cards = this.postsContainer.querySelectorAll('.post-card');
            cards.forEach((card, i) => {
                card.classList.add('filtered-in');
                card.style.animationDelay = `${i * 0.1}s`;
            });
        });
    }

    showEmptyState() {
        this.postsContainer.innerHTML = `
            <div class="empty-state">
                <i class="fas fa-search" style="font-size: 4rem; color: var(--text-tertiary); margin-bottom: 20px;"></i>
                <h3 style="color: var(--text-secondary); margin-bottom: 16px;">No posts found</h3>
                <p style="color: var(--text-tertiary);">Try adjusting your search or filter criteria</p>
            </div>
        `;
    }

    createPostElement(post, index) {
        const postCard = document.createElement('div');
        postCard.className = 'post-card';
        postCard.style.animationDelay = `${index * 0.1}s`;
        
        const postUrl = `https://www.reddit.com${post.permalink}`;
        const isImage = this.isImageUrl(post.url);
        const isVideo = post.is_video;
        
        if (this.isCompactView) {
            postCard.innerHTML = this.createCompactPostHTML(post, postUrl, isImage, isVideo);
        } else {
            postCard.innerHTML = this.createFullPostHTML(post, postUrl, isImage, isVideo);
        }

        // Add click handler
        postCard.addEventListener('click', (e) => {
            if (e.target.tagName === 'A' || e.target.closest('a')) {
                return;
            }
            this.openPost(postUrl);
        });

        // Add interaction animations
        postCard.addEventListener('mouseenter', () => {
            postCard.style.transform = this.isCompactView ? 'translateX(8px)' : 'translateY(-8px) rotateX(2deg)';
        });

        postCard.addEventListener('mouseleave', () => {
            postCard.style.transform = '';
        });

        return postCard;
    }

    createFullPostHTML(post, postUrl, isImage, isVideo) {
        return `
            <div class="post-header">
                <span class="subreddit-name">r/${post.subreddit}</span>
                <span class="post-author">u/${post.author}</span>
                <span class="post-time">${this.getTimeAgo(post.created_utc)}</span>
            </div>
            
            <h3 class="post-title">${this.escapeHtml(post.title)}</h3>
            
            ${post.selftext ? `<div class="post-content">${this.escapeHtml(post.selftext)}</div>` : ''}
            
            ${isImage && !isVideo ? `<img src="${post.url}" alt="Post image" class="post-image" loading="lazy" onerror="this.style.display='none'">` : ''}
            
            ${isVideo && post.media?.reddit_video ? `
                <video class="post-image" controls preload="metadata">
                    <source src="${post.media.reddit_video.fallback_url}" type="video/mp4">
                    Your browser does not support the video tag.
                </video>
            ` : ''}
            
            <div class="post-stats">
                <div class="post-score" title="Upvotes">
                    <i class="fas fa-arrow-up"></i>
                    <span>${this.formatNumber(post.score)}</span>
                </div>
                
                <div class="post-comments" title="Comments">
                    <i class="fas fa-comment"></i>
                    <span>${this.formatNumber(post.num_comments)}</span>
                </div>
                
                <a href="${postUrl}" target="_blank" rel="noopener noreferrer" class="post-link" title="View on Reddit">
                    <i class="fas fa-external-link-alt"></i>
                    <span>Reddit</span>
                </a>
            </div>
        `;
    }

    createCompactPostHTML(post, postUrl, isImage, isVideo) {
        return `
            ${isImage && !isVideo ? `<img src="${post.url}" alt="Post image" class="post-image" loading="lazy" onerror="this.style.display='none'">` : ''}
            
            <div class="post-content-wrapper">
                <div class="post-header">
                    <span class="subreddit-name">r/${post.subreddit}</span>
                    <span class="post-author">u/${post.author}</span>
                    <span class="post-time">${this.getTimeAgo(post.created_utc)}</span>
                </div>
                
                <h3 class="post-title">${this.escapeHtml(post.title)}</h3>
                
                ${post.selftext ? `<div class="post-content">${this.escapeHtml(post.selftext)}</div>` : ''}
                
                <div class="post-stats">
                    <div class="post-score">
                        <i class="fas fa-arrow-up"></i>
                        <span>${this.formatNumber(post.score)}</span>
                    </div>
                    
                    <div class="post-comments">
                        <i class="fas fa-comment"></i>
                        <span>${this.formatNumber(post.num_comments)}</span>
                    </div>
                    
                    <a href="${postUrl}" target="_blank" rel="noopener noreferrer" class="post-link">
                        <i class="fas fa-external-link-alt"></i>
                    </a>
                </div>
            </div>
        `;
    }

    openPost(url) {
        // Add a subtle animation before opening
        const overlay = document.createElement('div');
        overlay.style.cssText = `
            position: fixed; top: 0; left: 0; right: 0; bottom: 0;
            background: rgba(255, 255, 255, 0.1); backdrop-filter: blur(2px);
            z-index: 9999; opacity: 0; transition: opacity 0.2s ease;
        `;
        document.body.appendChild(overlay);
        
        requestAnimationFrame(() => {
            overlay.style.opacity = '1';
            setTimeout(() => {
                window.open(url, '_blank', 'noopener,noreferrer');
                overlay.remove();
            }, 100);
        });
    }

    isImageUrl(url) {
        if (!url) return false;
        
        // Check for common image extensions
        const imageExtensions = /\.(jpg|jpeg|png|gif|webp|bmp|svg)(\?|$)/i;
        if (imageExtensions.test(url)) return true;
        
        // Check for imgur, reddit images, etc.
        const imageHosts = [
            'i.imgur.com',
            'i.redd.it',
            'preview.redd.it',
            'external-preview.redd.it'
        ];
        
        try {
            const urlObj = new URL(url);
            return imageHosts.some(host => urlObj.hostname.includes(host));
        } catch {
            return false;
        }
    }

    formatNumber(num) {
        if (num >= 1000000) {
            return (num / 1000000).toFixed(1) + 'M';
        } else if (num >= 1000) {
            return (num / 1000).toFixed(1) + 'k';
        }
        return num.toString();
    }

    getTimeAgo(timestamp) {
        const now = Date.now() / 1000;
        const diff = now - timestamp;
        
        if (diff < 60) return 'Just now';
        if (diff < 3600) return Math.floor(diff / 60) + 'm ago';
        if (diff < 86400) return Math.floor(diff / 3600) + 'h ago';
        if (diff < 2592000) return Math.floor(diff / 86400) + 'd ago';
        if (diff < 31536000) return Math.floor(diff / 2592000) + 'mo ago';
        return Math.floor(diff / 31536000) + 'y ago';
    }

    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    showLoading() {
        this.loadingSpinner.style.display = 'block';
        this.postsContainer.style.display = 'none';
        this.refreshBtn.disabled = true;
        
        // Add spinning animation to refresh button
        const icon = this.refreshBtn.querySelector('i');
        if (icon) {
            icon.style.animation = 'spin 1s linear infinite';
        }
    }

    hideLoading() {
        this.loadingSpinner.style.display = 'none';
        this.postsContainer.style.display = 'grid';
        this.refreshBtn.disabled = false;
        
        // Remove spinning animation from refresh button
        const icon = this.refreshBtn.querySelector('i');
        if (icon) {
            icon.style.animation = '';
        }
    }

    showError() {
        this.errorMessage.style.display = 'block';
        this.postsContainer.style.display = 'none';
    }

    hideError() {
        this.errorMessage.style.display = 'none';
    }
}

// Additional utility functions
function addCustomSubreddit() {
    const customSubreddit = prompt('Enter subreddit name (without r/):');
    if (customSubreddit && customSubreddit.trim()) {
        const select = document.getElementById('subredditSelect');
        const option = document.createElement('option');
        option.value = customSubreddit.trim();
        option.textContent = `r/${customSubreddit.trim()}`;
        select.appendChild(option);
        select.value = customSubreddit.trim();
        
        // Trigger change event
        const event = new Event('change');
        select.dispatchEvent(event);
    }
}

// Keyboard shortcuts
document.addEventListener('keydown', (e) => {
    if (e.key === 'r' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        document.getElementById('refreshBtn').click();
    } else if (e.key === 'a' && (e.ctrlKey || e.metaKey) && e.shiftKey) {
        e.preventDefault();
        addCustomSubreddit();
    }
});

// Initialize the app when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    window.redditViewer = new RedditTrendingViewer();
    
    // Add keyboard shortcut hints
    console.log('Keyboard shortcuts:');
    console.log('Ctrl/Cmd + R: Refresh posts');
    console.log('Ctrl/Cmd + Shift + A: Add custom subreddit');
});

// Handle network status
window.addEventListener('online', () => {
    if (window.redditViewer && !window.redditViewer.isLoading) {
        window.redditViewer.loadPosts();
    }
});

window.addEventListener('offline', () => {
    console.log('You are offline. Posts will not update until connection is restored.');
});

// Add smooth scrolling for better UX
function scrollToTop() {
    window.scrollTo({
        top: 0,
        behavior: 'smooth'
    });
}

// Auto-refresh functionality (optional - uncomment to enable)
/*
setInterval(() => {
    if (window.redditViewer && !window.redditViewer.isLoading) {
        window.redditViewer.loadPosts();
    }
}, 300000); // Refresh every 5 minutes
*/
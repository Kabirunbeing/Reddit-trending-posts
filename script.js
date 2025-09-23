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
        this.bookmarkedPosts = this.loadBookmarks();
        this.isViewingBookmarks = false;
        this.loadingTimeout = null;
        this.maxRetries = 3;
        this.currentRetry = 0;
        this.isOnline = navigator.onLine;
        this.loadingStartTime = null;
        
        this.initializeElements();
        this.attachEventListeners();
        this.setupInfiniteScroll();
        this.setupParallaxEffect();
        this.setupLazyLoading();
        this.setupConnectionMonitoring();
        this.loadPosts();
    }

    initializeElements() {
        this.subredditSelect = document.getElementById('subredditSelect');
        this.sortSelect = document.getElementById('sortSelect');
        this.searchInput = document.getElementById('searchInput');
        this.refreshBtn = document.getElementById('refreshBtn');
        this.bookmarksBtn = document.getElementById('bookmarksBtn');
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

        this.bookmarksBtn.addEventListener('click', () => {
            this.toggleBookmarksView();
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

    setupLazyLoading() {
        // Create intersection observer for lazy loading images
        this.imageObserver = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    const img = entry.target;
                    const src = img.dataset.src;
                    
                    if (src) {
                        this.loadImageWithFallback(img, src);
                        this.imageObserver.unobserve(img);
                    }
                }
            });
        }, {
            rootMargin: '50px 0px', // Start loading 50px before image enters viewport
            threshold: 0.1
        });
    }

    setupConnectionMonitoring() {
        // Monitor online/offline status
        window.addEventListener('online', () => {
            this.isOnline = true;
            this.showNotification('Connection restored!', 'success');
            if (!this.isLoading && this.posts.length === 0) {
                this.loadPosts();
            }
        });

        window.addEventListener('offline', () => {
            this.isOnline = false;
            this.showNotification('You\'re offline', 'warning');
        });

        // Monitor connection changes
        if (navigator.connection) {
            navigator.connection.addEventListener('change', () => {
                console.log('Connection changed:', navigator.connection.effectiveType);
            });
        }
    }

    loadImageWithFallback(img, src) {
        // Create a new image to test loading
        const testImg = new Image();
        
        testImg.onload = () => {
            img.src = src;
            img.classList.add('loaded');
            img.classList.remove('loading');
        };
        
        testImg.onerror = () => {
            img.src = 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMzAwIiBoZWlnaHQ9IjIwMCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48cmVjdCB3aWR0aD0iMTAwJSIgaGVpZ2h0PSIxMDAlIiBmaWxsPSIjZjFmMWYxIi8+PHRleHQgeD0iNTAlIiB5PSI1MCUiIGZvbnQtZmFtaWx5PSJBcmlhbCwgc2Fucy1zZXJpZiIgZm9udC1zaXplPSIxNiIgZmlsbD0iIzk5OSIgdGV4dC1hbmNob3I9Im1pZGRsZSIgZHk9Ii4zZW0iPkltYWdlIE5vdCBBdmFpbGFibGU8L3RleHQ+PC9zdmc+';
            img.classList.add('error');
            img.classList.remove('loading');
        };
        
        img.classList.add('loading');
        testImg.src = src;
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
        
        // Check online status first
        if (!this.isOnline) {
            this.showOfflineMessage();
            return;
        }
        
        this.isLoading = true;
        this.loadingStartTime = Date.now();
        this.showSmartLoading();
        this.hideError();

        // Set intelligent timeout based on connection
        const timeoutDuration = this.getTimeoutDuration();
        this.loadingTimeout = setTimeout(() => {
            this.handleLoadingTimeout();
        }, timeoutDuration);

        try {
            const data = await this.fetchWithRetry();
            
            if (!data || !data.data || !data.data.children) {
                await this.loadPostsFromRSS();
                return;
            }

            this.posts = data.data.children.map(child => child.data);
            this.filteredPosts = [...this.posts];
            
            this.renderPostsProgressively();
            this.updatePostsCount();
            this.hideLoading();
            this.currentRetry = 0; // Reset retry count on success
            
        } catch (error) {
            console.error('Error fetching Reddit posts:', error);
            this.handleLoadingError(error);
        }
        
        this.clearLoadingTimeout();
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

    renderPostsProgressively() {
        this.postsContainer.innerHTML = '';
        
        if (this.filteredPosts.length === 0) {
            this.showEmptyState();
            return;
        }
        
        // Show skeleton loading first
        this.showSkeletonPosts();
        
        // Render posts in chunks to avoid blocking UI
        const chunkSize = 5;
        let currentIndex = 0;
        
        const renderChunk = () => {
            const chunk = this.filteredPosts.slice(currentIndex, currentIndex + chunkSize);
            
            chunk.forEach((post, index) => {
                const postElement = this.createPostElement(post, currentIndex + index);
                
                // Replace skeleton with actual post
                const skeletons = this.postsContainer.querySelectorAll('.skeleton-post');
                if (skeletons[currentIndex + index]) {
                    skeletons[currentIndex + index].replaceWith(postElement);
                } else {
                    this.postsContainer.appendChild(postElement);
                }
                
                // Setup lazy loading for images
                const lazyImages = postElement.querySelectorAll('.lazy-image');
                lazyImages.forEach(img => {
                    this.imageObserver.observe(img);
                });
            });
            
            currentIndex += chunkSize;
            
            if (currentIndex < this.filteredPosts.length) {
                // Use requestAnimationFrame for smooth rendering
                requestAnimationFrame(renderChunk);
            } else {
                // Trigger animation for all posts
                this.triggerPostAnimations();
            }
        };
        
        // Start rendering after a brief delay
        requestAnimationFrame(renderChunk);
    }

    showSkeletonPosts() {
        const skeletonCount = Math.min(this.filteredPosts.length || 10, 10);
        
        for (let i = 0; i < skeletonCount; i++) {
            const skeleton = this.createSkeletonPost();
            this.postsContainer.appendChild(skeleton);
        }
    }

    createSkeletonPost() {
        const skeleton = document.createElement('div');
        skeleton.className = 'post-card skeleton-post';
        skeleton.innerHTML = `
            <div class="post-header">
                <div class="skeleton-loader skeleton-tag"></div>
                <div class="skeleton-loader skeleton-author"></div>
                <div class="skeleton-loader skeleton-time"></div>
            </div>
            <div class="skeleton-loader skeleton-title"></div>
            <div class="skeleton-loader skeleton-text"></div>
            <div class="skeleton-loader skeleton-text short"></div>
            <div class="skeleton-loader skeleton-image"></div>
            <div class="post-stats">
                <div class="skeleton-loader skeleton-stat"></div>
                <div class="skeleton-loader skeleton-stat"></div>
                <div class="skeleton-loader skeleton-stat"></div>
            </div>
        `;
        return skeleton;
    }

    triggerPostAnimations() {
        const cards = this.postsContainer.querySelectorAll('.post-card:not(.skeleton-post)');
        cards.forEach((card, i) => {
            card.classList.add('filtered-in');
            card.style.animationDelay = `${i * 0.1}s`;
        });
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
            if (e.target.closest('.bookmark-btn')) {
                e.stopPropagation();
                this.toggleBookmark(post);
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
            
            ${isImage && !isVideo ? `<img data-src="${post.url}" alt="Post image" class="post-image lazy-image" loading="lazy">` : ''}
            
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
                
                <button class="bookmark-btn ${this.isBookmarked(post.id) ? 'bookmarked' : ''}" data-post-id="${post.id}" title="${this.isBookmarked(post.id) ? 'Remove bookmark' : 'Bookmark this post'}">
                    <i class="fas fa-bookmark"></i>
                </button>
                
                <a href="${postUrl}" target="_blank" rel="noopener noreferrer" class="post-link" title="View on Reddit">
                    <i class="fas fa-external-link-alt"></i>
                    <span>Reddit</span>
                </a>
            </div>
        `;
    }

    createCompactPostHTML(post, postUrl, isImage, isVideo) {
        return `
            ${isImage && !isVideo ? `<img data-src="${post.url}" alt="Post image" class="post-image lazy-image" loading="lazy">` : ''}
            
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
                    
                    <button class="bookmark-btn ${this.isBookmarked(post.id) ? 'bookmarked' : ''}" data-post-id="${post.id}" title="${this.isBookmarked(post.id) ? 'Remove bookmark' : 'Bookmark this post'}">
                        <i class="fas fa-bookmark"></i>
                    </button>
                    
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

    // Bookmark functionality
    loadBookmarks() {
        const bookmarks = localStorage.getItem('redditBookmarks');
        return bookmarks ? JSON.parse(bookmarks) : [];
    }

    saveBookmarks() {
        localStorage.setItem('redditBookmarks', JSON.stringify(this.bookmarkedPosts));
    }

    isBookmarked(postId) {
        return this.bookmarkedPosts.some(post => post.id === postId);
    }

    toggleBookmark(post) {
        const existingIndex = this.bookmarkedPosts.findIndex(bookmark => bookmark.id === post.id);
        
        if (existingIndex !== -1) {
            // Remove bookmark
            this.bookmarkedPosts.splice(existingIndex, 1);
            this.showNotification('Bookmark removed', 'removed');
        } else {
            // Add bookmark
            const bookmarkData = {
                ...post,
                bookmarked_at: Date.now()
            };
            this.bookmarkedPosts.unshift(bookmarkData); // Add to beginning
            this.showNotification('Post bookmarked!', 'added');
        }
        
        this.saveBookmarks();
        
        // Update bookmark button state
        this.updateBookmarkButtons();
        
        // Update bookmarks view if currently viewing
        if (this.isViewingBookmarks) {
            this.displayBookmarks();
        }
    }

    updateBookmarkButtons() {
        const bookmarkBtns = document.querySelectorAll('.bookmark-btn');
        bookmarkBtns.forEach(btn => {
            const postId = btn.dataset.postId;
            const isBookmarked = this.isBookmarked(postId);
            
            btn.classList.toggle('bookmarked', isBookmarked);
            btn.title = isBookmarked ? 'Remove bookmark' : 'Bookmark this post';
            
            // Update icon
            const icon = btn.querySelector('i');
            if (icon) {
                icon.className = isBookmarked ? 'fas fa-bookmark' : 'far fa-bookmark';
            }
        });
    }

    toggleBookmarksView() {
        this.isViewingBookmarks = !this.isViewingBookmarks;
        
        if (this.isViewingBookmarks) {
            this.displayBookmarks();
            this.bookmarksBtn.classList.add('active');
            this.bookmarksBtn.innerHTML = '<i class="fas fa-arrow-left"></i> Back to Posts';
        } else {
            this.renderPosts();
            this.bookmarksBtn.classList.remove('active');
            this.bookmarksBtn.innerHTML = '<i class="fas fa-bookmark"></i> Bookmarks';
        }
    }

    displayBookmarks() {
        this.postsContainer.innerHTML = '';
        
        if (this.bookmarkedPosts.length === 0) {
            this.showEmptyBookmarks();
            return;
        }
        
        // Update posts count
        this.postsCount.textContent = `${this.bookmarkedPosts.length} bookmarked posts`;
        
        this.bookmarkedPosts.forEach((post, index) => {
            const postElement = this.createPostElement(post, index);
            this.postsContainer.appendChild(postElement);
        });
        
        // Add animation
        requestAnimationFrame(() => {
            const cards = this.postsContainer.querySelectorAll('.post-card');
            cards.forEach((card, i) => {
                card.classList.add('filtered-in');
                card.style.animationDelay = `${i * 0.1}s`;
            });
        });
    }

    showEmptyBookmarks() {
        this.postsContainer.innerHTML = `
            <div class="empty-state">
                <i class="fas fa-bookmark" style="font-size: 4rem; color: var(--text-tertiary); margin-bottom: 20px;"></i>
                <h3 style="color: var(--text-secondary); margin-bottom: 16px;">No bookmarks yet</h3>
                <p style="color: var(--text-tertiary);">Start bookmarking posts you want to save for later!</p>
                <button onclick="window.redditViewer.toggleBookmarksView()" style="
                    margin-top: 20px; 
                    padding: 12px 24px; 
                    background: var(--accent-gradient); 
                    color: var(--bg-primary); 
                    border: none; 
                    border-radius: var(--radius-md); 
                    cursor: pointer;
                    font-weight: 600;
                ">Browse Posts</button>
            </div>
        `;
    }

    showNotification(message, type = 'info') {
        const notification = document.createElement('div');
        notification.className = `notification ${type}`;
        notification.innerHTML = `
            <i class="fas ${type === 'added' ? 'fa-bookmark' : 'fa-trash-alt'}"></i>
            <span>${message}</span>
        `;
        
        // Style the notification
        notification.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            background: var(--bg-glass);
            backdrop-filter: blur(20px);
            color: var(--text-primary);
            padding: 16px 20px;
            border-radius: var(--radius-md);
            border: 1px solid ${type === 'added' ? 'rgba(76, 175, 80, 0.3)' : 'rgba(244, 67, 54, 0.3)'};
            box-shadow: var(--shadow-medium);
            z-index: 10000;
            display: flex;
            align-items: center;
            gap: 12px;
            font-weight: 600;
            animation: slideInRight 0.3s ease-out;
            transition: all 0.3s ease;
        `;
        
        document.body.appendChild(notification);
        
        // Auto-remove after 3 seconds
        setTimeout(() => {
            notification.style.opacity = '0';
            notification.style.transform = 'translateX(100%)';
            setTimeout(() => {
                if (notification.parentElement) {
                    notification.remove();
                }
            }, 300);
        }, 3000);
    }

    // Smart Loading Methods
    getTimeoutDuration() {
        // Adaptive timeout based on connection and retry count
        const baseTimeout = 10000; // 10 seconds
        const retryMultiplier = Math.pow(1.5, this.currentRetry);
        const connectionMultiplier = this.getConnectionSpeed();
        
        return Math.min(baseTimeout * retryMultiplier * connectionMultiplier, 30000); // Max 30 seconds
    }

    getConnectionSpeed() {
        // Estimate connection speed for adaptive timeout
        if (navigator.connection) {
            const effectiveType = navigator.connection.effectiveType;
            switch (effectiveType) {
                case 'slow-2g': return 3;
                case '2g': return 2;
                case '3g': return 1.5;
                case '4g': return 1;
                default: return 1;
            }
        }
        return 1; // Default multiplier
    }

    async fetchWithRetry() {
        const proxyUrls = [
            `https://api.allorigins.win/get?url=${encodeURIComponent(`https://www.reddit.com/r/${this.currentSubreddit}/${this.currentSort}.json?limit=50`)}`,
            `https://corsproxy.io/?${encodeURIComponent(`https://www.reddit.com/r/${this.currentSubreddit}/${this.currentSort}.json?limit=50`)}`,
            `https://cors-anywhere.herokuapp.com/https://www.reddit.com/r/${this.currentSubreddit}/${this.currentSort}.json?limit=50`
        ];

        let lastError = null;

        // Try each proxy until one works
        for (const proxyUrl of proxyUrls) {
            try {
                console.log(`Trying proxy (attempt ${this.currentRetry + 1}): ${proxyUrl.split('?')[0]}`);
                
                const controller = new AbortController();
                const timeoutId = setTimeout(() => controller.abort(), 8000); // 8 second timeout per request
                
                const response = await fetch(proxyUrl, {
                    headers: { 'User-Agent': 'RedditTrendingViewer/2.0' },
                    signal: controller.signal
                });

                clearTimeout(timeoutId);

                if (!response.ok) {
                    throw new Error(`HTTP error! status: ${response.status}`);
                }

                const responseData = await response.json();
                
                // Handle different proxy response formats
                let data;
                if (responseData.contents) {
                    data = JSON.parse(responseData.contents);
                } else if (responseData.data) {
                    data = responseData;
                } else {
                    data = responseData;
                }
                
                if (data && data.data && data.data.children) {
                    return data;
                }
            } catch (error) {
                console.warn(`Proxy failed: ${error.message}`);
                lastError = error;
                continue;
            }
        }
        
        throw lastError || new Error('All proxies failed');
    }

    handleLoadingTimeout() {
        console.warn('Loading timeout reached');
        this.showTimeoutMessage();
        this.clearLoadingTimeout();
        this.isLoading = false;
    }

    handleLoadingError(error) {
        if (this.currentRetry < this.maxRetries) {
            this.currentRetry++;
            console.log(`Retrying... (${this.currentRetry}/${this.maxRetries})`);
            this.showRetryMessage();
            setTimeout(() => this.loadPosts(), 2000 * this.currentRetry); // Exponential backoff
        } else {
            this.showError();
            this.hideLoading();
            this.currentRetry = 0;
        }
    }

    clearLoadingTimeout() {
        if (this.loadingTimeout) {
            clearTimeout(this.loadingTimeout);
            this.loadingTimeout = null;
        }
    }

    showSmartLoading() {
        this.loadingSpinner.style.display = 'block';
        this.postsContainer.style.display = 'none';
        this.refreshBtn.disabled = true;
        
        // Update loading message based on retry count
        const loadingText = this.loadingSpinner.querySelector('p');
        if (this.currentRetry > 0) {
            loadingText.textContent = `Retrying... (${this.currentRetry}/${this.maxRetries})`;
        } else {
            loadingText.textContent = 'Loading trending posts...';
        }
        
        // Add spinning animation to refresh button
        const icon = this.refreshBtn.querySelector('i');
        if (icon) {
            icon.style.animation = 'spin 1s linear infinite';
        }

        // Show progress indicator
        this.updateLoadingProgress();
    }

    updateLoadingProgress() {
        const progressInterval = setInterval(() => {
            if (!this.isLoading) {
                clearInterval(progressInterval);
                return;
            }
            
            const elapsed = Date.now() - this.loadingStartTime;
            const timeout = this.getTimeoutDuration();
            const progress = Math.min((elapsed / timeout) * 100, 95); // Never show 100% until actually done
            
            let progressBar = document.querySelector('.loading-progress');
            if (!progressBar) {
                progressBar = document.createElement('div');
                progressBar.className = 'loading-progress';
                progressBar.innerHTML = '<div class="loading-progress-bar"></div>';
                this.loadingSpinner.appendChild(progressBar);
            }
            
            const bar = progressBar.querySelector('.loading-progress-bar');
            bar.style.width = `${progress}%`;
            
            if (progress > 80) {
                progressBar.classList.add('warning');
            }
        }, 100);
    }

    showTimeoutMessage() {
        this.showCustomError('Connection timeout', 'The request is taking too long. Please check your connection and try again.', 'fas fa-clock');
    }

    showRetryMessage() {
        const retryNotification = document.createElement('div');
        retryNotification.className = 'retry-notification';
        retryNotification.innerHTML = `
            <i class="fas fa-redo"></i>
            <span>Retrying... (${this.currentRetry}/${this.maxRetries})</span>
        `;
        
        retryNotification.style.cssText = `
            position: fixed;
            top: 20px;
            left: 50%;
            transform: translateX(-50%);
            background: var(--bg-glass);
            backdrop-filter: blur(20px);
            color: var(--text-primary);
            padding: 12px 20px;
            border-radius: var(--radius-md);
            border: 1px solid rgba(255, 193, 7, 0.3);
            box-shadow: var(--shadow-medium);
            z-index: 10000;
            display: flex;
            align-items: center;
            gap: 12px;
            font-weight: 600;
            animation: slideInDown 0.3s ease-out;
        `;
        
        document.body.appendChild(retryNotification);
        
        setTimeout(() => {
            if (retryNotification.parentElement) {
                retryNotification.remove();
            }
        }, 3000);
    }

    showOfflineMessage() {
        this.showCustomError('You\'re offline', 'Please check your internet connection and try again.', 'fas fa-wifi');
    }

    showCustomError(title, message, iconClass) {
        this.errorMessage.style.display = 'block';
        this.postsContainer.style.display = 'none';
        this.hideLoading();
        
        this.errorMessage.innerHTML = `
            <i class="${iconClass}"></i>
            <h3>${title}</h3>
            <p>${message}</p>
            <button id="retryBtn" class="retry-btn">Try Again</button>
        `;
        
        // Re-attach retry event listener
        document.getElementById('retryBtn').addEventListener('click', () => {
            this.currentRetry = 0;
            this.loadPosts();
        });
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
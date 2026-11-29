        const themeToggle = document.getElementById('themeToggle');
        const body = document.body;
        const initTheme = () => {
            const savedTheme = localStorage.getItem('theme');
            const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
            
            let theme = 'light';
            if (savedTheme) {
                theme = savedTheme;
            } else if (prefersDark) {
                theme = 'dark';
            }
            body.setAttribute('data-theme', theme);
            updateButtonText(theme);
        };
		const updateButtonText = (theme) => {
		    themeToggle.innerHTML = theme === 'light' 
		        ? `
		        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
		            <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8z"/>
		            <path d="M12 6v1.9l2.85 2.85c.09.09.15.21.15.35 0 .28-.22.5-.5.5s-.5-.22-.5-.5c0-.14.06-.26.15-.35L12 8.9V6c-.55 0-1-.45-1-1s.45-1 1-1 1 .45 1 1-.45 1-1 1z"/>
		        </svg>
		        dark`
		        : `
		        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
		            <path d="M20 15.31L23.31 12 20 8.69V4h-4.69L12 .69 8.69 4H4v4.69L.69 12 4 15.31V20h4.69L12 23.31 15.31 20H20v-4.69zM12 18c-3.31 0-6-2.69-6-6s2.69-6 6-6 6 2.69 6 6-2.69 6-6 6z"/>
		        </svg>
		        light`;
		};
        themeToggle.addEventListener('click', () => {
            const currentTheme = body.getAttribute('data-theme');
            const newTheme = currentTheme === 'light' ? 'dark' : 'light';
            
            body.setAttribute('data-theme', newTheme);
            localStorage.setItem('theme', newTheme);
            updateButtonText(newTheme);
            body.style.opacity = '0.8';
            setTimeout(() => {
                body.style.opacity = '1';
            }, 300);
        });
        initTheme();

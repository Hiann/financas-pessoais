// Roda antes do app: tema e valores escondidos (arquivo separado para a CSP não precisar liberar script inline).
(function () {
        var pref = localStorage.getItem('financas_theme') || 'system';
        var dark = pref === 'system' ? !window.matchMedia('(prefers-color-scheme: light)').matches : pref !== 'light';
        document.documentElement.dataset.theme = dark ? 'dark' : 'light';
        // Sempre abre com os valores escondidos; o olhinho mostra só nesta sessão.
        document.documentElement.dataset.privacy = 'on';
      })();

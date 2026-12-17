const normalizeApiUrl = (url: string): string => {
    const trimmed = url.trim();
    return trimmed.endsWith('/') ? trimmed : `${trimmed}/`;
};

const getDynamicApiUrl = (): string | null => {
    try {
        if (typeof window === 'undefined') return null;

        // 1. Dentro de Electron (PC Servidor, Cliente LAN o Cliente Web)
        if ((window as any).electronAPI?.getApiUrlSync) {
            const url = (window as any).electronAPI.getApiUrlSync();
            if (url && typeof url === 'string' && url.trim() !== '') {
                return normalizeApiUrl(url);
            }
        }

        // 2. Override explícito opcional para despliegues web con API en otro dominio o subcarpeta
        //    Ej: window.__PCX_API_URL__ = 'https://api.mirestaurante.com/api/'
        //    o <meta name="pcx-api-url" content="https://api.mirestaurante.com/api/">
        const globalOverride = (window as any).__PCX_API_URL__;
        if (typeof globalOverride === 'string' && globalOverride.trim() !== '') {
            return normalizeApiUrl(globalOverride);
        }
        if (typeof document !== 'undefined') {
            const metaApi = document.querySelector('meta[name="pcx-api-url"]')?.getAttribute('content');
            if (metaApi && metaApi.trim() !== '') {
                return normalizeApiUrl(metaApi);
            }
        }

        const loc = window.location;
        if (loc && (loc.protocol === 'http:' || loc.protocol === 'https:')) {
            const host = loc.hostname || '';
            const port = loc.port || '';
            const isPrivateLan =
                host === 'localhost' ||
                host === '127.0.0.1' ||
                /^192\.168\.\d{1,3}\.\d{1,3}$/.test(host) ||
                /^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host) ||
                /^172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}$/.test(host);

            // 3. Navegador de tablet/celular conectado al servidor local POSComandex por Wi-Fi
            if (isPrivateLan && port && port !== '4200' && port !== '80' && port !== '443') {
                return `${loc.origin}/api/`;
            }

            // 4. Despliegue Web en producción (subdominio o dominio propio: https://cliente.poscomandex.com)
            if (!isPrivateLan && host !== '') {
                return `${loc.origin}/api/`;
            }
        }
    } catch {
        return null;
    }
    return null;
};

export const environment = {
    production: false,
    get urlApi(): string {
        return getDynamicApiUrl() || 'http://localhost:8000/api/';
    },
    secretKey: '1037b32c1b110e664633bf12f0714c26fe63f01beb809bde74621bbfec276b8d0d5f1a583e17c3d1d6cbbdaeadc5915e5343c9b9dfffc6d680ccfca26e014e3ed8bc42062d5b5048d5d07601e3c295a681d9fcd5dd307f225890e10e6c69119ff0352fc3aef5c5df098648eda4adf9616d9cbfb288e2d2ca863f91a48876f70e'
};

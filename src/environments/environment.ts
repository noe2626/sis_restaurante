const getElectronApiUrl = (): string | null => {
    try {
        if (typeof window !== 'undefined' && (window as any).electronAPI?.getApiUrlSync) {
            const url = (window as any).electronAPI.getApiUrlSync();
            if (url && typeof url === 'string' && url.trim() !== '') {
                return url.endsWith('/') ? url : `${url}/`;
            }
        }
    } catch {
        return null;
    }
    return null;
};

export const environment = {
    production: false,
    //urlApi: 'http://localhost/rojovivo/back/public/api/',
    get urlApi(): string {
        return getElectronApiUrl() || 'http://localhost:8000/api/';
    },
    secretKey: '1037b32c1b110e664633bf12f0714c26fe63f01beb809bde74621bbfec276b8d0d5f1a583e17c3d1d6cbbdaeadc5915e5343c9b9dfffc6d680ccfca26e014e3ed8bc42062d5b5048d5d07601e3c295a681d9fcd5dd307f225890e10e6c69119ff0352fc3aef5c5df098648eda4adf9616d9cbfb288e2d2ca863f91a48876f70e'
};

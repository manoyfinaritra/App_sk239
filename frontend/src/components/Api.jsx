import axios from "axios";

const hostname = window.location.hostname;
const isLocal =
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "::1" ||
    hostname === "";

const Api = axios.create({
    // Détection auto local / InfinityFree
    // Local (htdocs) : http://localhost/App_sk239/
    // Prod : https://ctmmds.infinityfree.me/
    baseURL: isLocal
        ? "http://localhost:8080/App_sk239/backend/"
        : "/backend/", // InfinityFree
})


Api.interceptors.request.use(config => {
    try {
        const user = JSON.parse(localStorage.getItem('user') || 'null');
        if (user?.token) {
            config.headers.Authorization = `Bearer ${user.token}`;
            // Apache peut supprimer Authorization avant l'exécution de PHP.
            config.headers['X-CTM-Token'] = user.token;
        }
    } catch { /* Session absente ou invalide. */ }
    return config;
});

export default Api

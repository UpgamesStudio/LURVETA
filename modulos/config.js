// ========================================
// 📋 CONFIGURACIÓN CENTRALIZADA - LURVETA
// ========================================

require('dotenv').config();

// Validar variables de entorno críticas
if (!process.env.MONGODB_URI || !process.env.JWT_SECRET) {
    console.error("❌ FALTAN VARIABLES DE ENTORNO CRÍTICAS");
    console.error("   → MONGODB_URI y JWT_SECRET son obligatorias");
    process.exit(1);
}

const limpio = v => String(v ?? '').trim().replace(/^(['"])(.*)\1$/s, '$2').trim();

const URL_PUBLICA = 'https://lurveta.com';
const urlEntorno = limpio(process.env.APP_URL).replace(/\/+$/, '');
const APP_URL = !urlEntorno || /^https?:\/\/(?:www\.)?upgames\.games$/i.test(urlEntorno)
    ? URL_PUBLICA
    : urlEntorno;

const config = {
    APP_URL,
    // ========== SERVIDOR ==========
    PORT: process.env.PORT || 10000,
    // Sin NODE_ENV el modo «development» apaga todos los límites de peticiones: en Railway se asume producción (Shield D-15)
    NODE_ENV: process.env.NODE_ENV || (process.env.RAILWAY_ENVIRONMENT_NAME || process.env.RAILWAY_ENVIRONMENT ? 'production' : 'development'),
    
    // ========== BASE DE DATOS ==========
    MONGODB_URI: process.env.MONGODB_URI,
    MONGODB_OPTIONS: {
        maxPoolSize: process.env.NODE_ENV === 'production' ? 50 : 10,
        minPoolSize: process.env.NODE_ENV === 'production' ? 10 : 1,
        serverSelectionTimeoutMS: 5000,
        socketTimeoutMS: 45000,
    },
    
    // ========== SEGURIDAD ==========
    JWT_SECRET: process.env.JWT_SECRET,
    JWT_ACCESS_EXPIRATION: '15m',  // Access token corto
    JWT_REFRESH_EXPIRATION: '7d',  // Refresh token largo
    JWT_REFRESH_SECRET: process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET + '_refresh',
    
    // ========== CORS ==========
    // Dominios del frontend. Además se permiten el de APP_URL y los de CORS_ORIGINS
    // (separados por comas), para que un cambio de dominio no deje la web sin API.
    ALLOWED_ORIGINS: [...new Set([
        URL_PUBLICA,
        "https://www.lurveta.com",
        // Fuera a propósito: upgames.games (su DNS apunta a GitHub Pages sin sitio: cualquiera podría reclamarlo)
        // y roucedevstudio.github.io (cuenta antigua renombrada, el nombre puede registrarlo otra persona).
        // Si se recupera el control de uno de ellos, se añade por CORS_ORIGINS sin tocar el código.
        // La cuenta de GitHub pasó de RouceDevStudio a UpgamesStudio: GitHub Pages cambia de dominio
        'https://upgamesstudio.github.io',
        'http://localhost:3000',
        'http://localhost:5500',
        'http://127.0.0.1:5500',
        'http://localhost:7700',
        // app Android de Lurveta RACING (Capacitor sirve el juego desde este origen)
        'https://localhost',
        'capacitor://localhost',
        ...[APP_URL, ...String(process.env.CORS_ORIGINS || '').split(',')]
            .map(u => { try { return new URL(String(u).trim()).origin; } catch (_) { return null; } }).filter(Boolean),
    ])],
    
    // ========== ECONOMÍA CPM ==========
    // Lurveta NO paga por descargas: paga por visualizaciones de publicidad.
    // Lo que gana el creador por cada 1.000 visualizaciones de publicidad verificadas en la
    // página puente (el visitante ve los anuncios durante la espera, sin bloqueador).
    // Tarifa vigente: US$1,50 (75 UpCoins). Se puede ajustar con la variable CPM_VALUE.
    CPM_VALUE: Math.max(0, Math.min(5, parseFloat(process.env.CPM_VALUE) || 1.50)),
    AUTHOR_PERCENTAGE: 1.00,              // el CPM de arriba ya es la parte del creador
    MIN_WITHDRAWAL: 10,                   // Mínimo $10 USD para retiro
    MAX_DOWNLOADS_PER_IP_PER_DAY: 2,      // Límite anti-bots
    
    // ========== RATE LIMITING ==========
    RATE_LIMIT: {
        GENERAL: {
            windowMs: 15 * 60 * 1000,     // 15 minutos
            max: Math.max(200, parseInt(process.env.RATE_LIMIT_GENERAL, 10) || 2000),   // por usuario (o IP si es invitado)
        },
        AUTH: {
            windowMs: 15 * 60 * 1000,     // 15 minutos
            max: 5,                        // Solo 5 intentos de login
        },
        CREATE: {
            windowMs: 60 * 60 * 1000,     // 1 hora
            max: 50,                       // 50 creaciones
        },
        DOWNLOAD_VALIDATION: {
            windowMs: 60 * 1000,           // 1 minuto
            max: 10,                       // 10 validaciones
        }
    },
    
    // ========== PAYPAL ==========
    // limpio(): quita espacios, saltos de línea y comillas que se cuelan al pegar en Railway
    PAYPAL_CLIENT_ID:     limpio(process.env.PAYPAL_CLIENT_ID)     || null,
    PAYPAL_CLIENT_SECRET: limpio(process.env.PAYPAL_CLIENT_SECRET) || null,
    PAYPAL_MODE:          (limpio(process.env.PAYPAL_MODE) || 'sandbox').toLowerCase() === 'live' ? 'live' : 'sandbox', // 'sandbox' | 'live'

    // ========== CARACTERÍSTICAS ==========
    FEATURES: {
        ENABLE_FRAUD_DETECTION: true,
        ENABLE_AUTO_PAYMENTS: !!(process.env.PAYPAL_CLIENT_ID && process.env.PAYPAL_CLIENT_SECRET),
        ENABLE_EMAIL_NOTIFICATIONS: false,  // Requiere configurar servicio de email
    },
    
    // ========== LOGS ==========
    LOG_LEVEL: process.env.LOG_LEVEL || 'info',
};

// Validación adicional
if (config.NODE_ENV === 'production') {
    if (!config.JWT_REFRESH_SECRET || config.JWT_REFRESH_SECRET === config.JWT_SECRET) {
        console.warn("⚠️ ADVERTENCIA: JWT_REFRESH_SECRET no está configurado. Usando derivado del JWT_SECRET.");
    }
}

module.exports = config;

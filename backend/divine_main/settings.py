import os
import sys
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
# Docker injects .env.consumer or .env.admin before startup. A local process
# that has not set DEPLOYMENT_MODE loads the consumer file. Tests do not read
# either file.
_deployment_mode = os.getenv('DEPLOYMENT_MODE', 'consumer').strip().lower()
if _deployment_mode not in {'consumer', 'admin'}:
    _deployment_mode = 'consumer'
if 'test' not in sys.argv:
    load_dotenv(BASE_DIR / f'.env.{_deployment_mode}', override=False)


def csv_environment(name, default=""):
    return [value.strip() for value in os.getenv(name, default).split(",") if value.strip()]


def optional_environment(name):
    value = os.getenv(name, "").strip()
    if (
        not value
        or "your_" in value.lower()
        or "your-" in value.lower()
        or "replace-with" in value.lower()
        or "<" in value
    ):
        return ""
    return value


def boolean_environment(name, default=False):
    """Read a boolean environment value without treating any non-empty text as true."""
    value = os.getenv(name)
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}

# Core settings. Keep production safe when the deployment environment does not
# explicitly provide DEBUG; local development can opt in with DEBUG=true in the
# ignored .env.consumer or .env.admin file.
DEBUG = boolean_environment('DEBUG', False)
IS_TESTING = 'test' in sys.argv
ENVIRONMENT = os.getenv('ENVIRONMENT', '').strip().lower()
if ENVIRONMENT not in {'local', 'dev', 'prod'}:
    # Unset ENVIRONMENT keeps current production hosts working when DEBUG is off.
    ENVIRONMENT = 'dev' if DEBUG else 'prod'

# One codebase, two processes. Travel Lykke selects this with DEPLOYMENT_MODE.
# Default consumer keeps the public API as the process that starts when unset.
DEPLOYMENT_MODE = os.getenv('DEPLOYMENT_MODE', 'consumer').strip().lower()
if DEPLOYMENT_MODE not in {'consumer', 'admin'}:
    DEPLOYMENT_MODE = 'consumer'

SECRET_KEY = os.getenv('DJANGO_SECRET_KEY', 'default-insecure-key-for-dev')

# Hosts and browser origins differ by deployment and by dev/prod.
# ALLOWED_HOSTS and CORS_ALLOWED_ORIGINS still override these defaults.
if DEPLOYMENT_MODE == 'admin':
    if ENVIRONMENT == 'prod':
        _DEFAULT_ALLOWED_HOSTS = 'admin-api.divinestonegallery.com'
        _DEFAULT_CORS_ORIGINS = (
            'https://divinestonegallery.com,'
            'https://www.divinestonegallery.com'
        )
        _DEFAULT_INVITATION_REDIRECT_URL = 'https://divinestonegallery.com/sign-up'
    else:
        _DEFAULT_ALLOWED_HOSTS = 'admin-api.divinestonegallery.com,localhost,127.0.0.1'
        _DEFAULT_CORS_ORIGINS = (
            'https://dev.divinestonegallery.com,'
            'https://www.dev.divinestonegallery.com'
        )
        _DEFAULT_INVITATION_REDIRECT_URL = 'https://dev.divinestonegallery.com/sign-up'
else:
    if ENVIRONMENT == 'prod':
        _DEFAULT_ALLOWED_HOSTS = (
            'api.divinestonegallery.com,'
            'divinestonegallery.com,'
            'www.divinestonegallery.com'
        )
        _DEFAULT_CORS_ORIGINS = (
            'https://divinestonegallery.com,'
            'https://www.divinestonegallery.com'
        )
        _DEFAULT_INVITATION_REDIRECT_URL = 'https://divinestonegallery.com/sign-up'
    else:
        _DEFAULT_ALLOWED_HOSTS = (
            'dev-api.divinestonegallery.com,'
            'localhost,'
            '127.0.0.1'
        )
        _DEFAULT_CORS_ORIGINS = (
            'https://dev.divinestonegallery.com,'
            'https://www.dev.divinestonegallery.com'
        )
        _DEFAULT_INVITATION_REDIRECT_URL = 'https://dev.divinestonegallery.com/sign-up'

_DEFAULT_CLERK_AUTHORIZED_PARTIES = _DEFAULT_CORS_ORIGINS
if ENVIRONMENT != 'prod':
    _DEFAULT_CLERK_AUTHORIZED_PARTIES = (
        f'{_DEFAULT_CORS_ORIGINS},'
        'http://localhost:3000,'
        'http://127.0.0.1:3000'
    )

ALLOWED_HOSTS = csv_environment('ALLOWED_HOSTS', _DEFAULT_ALLOWED_HOSTS)
APPEND_SLASH = False

# Application definition
INSTALLED_APPS = [
    'django.contrib.admin',
    'django.contrib.auth',
    'django.contrib.contenttypes',
    'django.contrib.sessions',
    'django.contrib.messages',
    'django.contrib.staticfiles',
    'rest_framework',
    'drf_spectacular',
    'corsheaders',

    # V1 Business Domains
    'app.common',
    'app.accounts',
    'app.leads',
    'app.integrations',
    'app.products',
    'app.reviews',
    'app.contactus',
    'app.faq',
    'app.orders',
]

MIDDLEWARE = [
    'django.middleware.security.SecurityMiddleware',
    'django.contrib.sessions.middleware.SessionMiddleware',
    'corsheaders.middleware.CorsMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
    'app.common.middlewares.logging_middleware.ObservabilityMiddleware',
]

ROOT_URLCONF = (
    'divine_main.urls_admin' if DEPLOYMENT_MODE == 'admin' else 'divine_main.urls_consumer'
)

TEMPLATES = [
    {
        'BACKEND': 'django.template.backends.django.DjangoTemplates',
        'DIRS': [BASE_DIR / 'templates'],
        'APP_DIRS': True,
        'OPTIONS': {
            'context_processors': [
                'django.template.context_processors.debug',
                'django.template.context_processors.request',
                'django.contrib.auth.context_processors.auth',
                'django.contrib.messages.context_processors.messages',
            ],
        },
    },
]

WSGI_APPLICATION = 'divine_main.wsgi.application'
TEST_RUNNER = 'divine_main.test_runner.ProjectTestRunner'

# PostgreSQL is the only supported database. A missing or non-PostgreSQL
# DATABASE_URL is a startup error. Tests never open that URL: they require
# DIVINE_TEST_DATABASE_URL and a separate local disposable database.
import dj_database_url
from django.core.exceptions import ImproperlyConfigured

from divine_main.test_database import validate_disposable_test_database


def _postgresql_url(url, purpose):
    if not url:
        raise ImproperlyConfigured(
            f'{purpose} is required and must be a PostgreSQL URL. SQLite is not supported.'
        )
    try:
        parsed = dj_database_url.parse(url)
    except (ValueError, dj_database_url.UnknownSchemeError) as exc:
        raise ImproperlyConfigured(
            f'{purpose} must be a PostgreSQL URL. SQLite is not supported.'
        ) from exc
    if not str(parsed.get('ENGINE') or '').endswith('postgresql'):
        raise ImproperlyConfigured(
            f'{purpose} must use PostgreSQL. SQLite is not supported.'
        )
    return parsed


_application_url = os.getenv('DATABASE_URL', '').strip()
if IS_TESTING:
    _test_url = os.getenv('DIVINE_TEST_DATABASE_URL', '').strip()
    if not _test_url:
        raise ImproperlyConfigured(
            'DIVINE_TEST_DATABASE_URL is required. Tests use a local disposable '
            'PostgreSQL database and will not fall back to SQLite or DATABASE_URL.'
        )
    _local_test = _postgresql_url(_test_url, 'DIVINE_TEST_DATABASE_URL')
    _local_test['CONN_MAX_AGE'] = 0
    _local_test['TEST'] = {'NAME': 'test_%s' % _local_test.get('NAME')}
    _application = _postgresql_url(_application_url, 'DATABASE_URL') if _application_url else None
    validate_disposable_test_database(_local_test, _application)
    DATABASES = {'default': _local_test}
else:
    _postgresql_url(_application_url, 'DATABASE_URL')
    DATABASES = {
        'default': dj_database_url.config(
            conn_max_age=600,
            conn_health_checks=True,
        )
    }

# Password validation
AUTH_PASSWORD_VALIDATORS = [
    {'NAME': 'django.contrib.auth.password_validation.UserAttributeSimilarityValidator'},
    {'NAME': 'django.contrib.auth.password_validation.MinimumLengthValidator'},
    {'NAME': 'django.contrib.auth.password_validation.CommonPasswordValidator'},
    {'NAME': 'django.contrib.auth.password_validation.NumericPasswordValidator'},
]

# Internationalization
LANGUAGE_CODE = 'en-us'
TIME_ZONE = 'UTC'
USE_I18N = True
USE_TZ = True

# Static files (CSS, JavaScript, Images)
STATIC_URL = 'static/'
STATIC_ROOT = BASE_DIR / 'static'

# Default primary key field type
DEFAULT_AUTO_FIELD = 'django.db.models.BigAutoField'

# Browser origins allowed to call this API.
CORS_ALLOWED_ORIGINS = csv_environment('CORS_ALLOWED_ORIGINS', _DEFAULT_CORS_ORIGINS)
if DEBUG or ENVIRONMENT == 'local':
    for local_origin in ('http://localhost:3000', 'http://127.0.0.1:3000'):
        if local_origin not in CORS_ALLOWED_ORIGINS:
            CORS_ALLOWED_ORIGINS.append(local_origin)

# Keep CSRF protection aligned with the browser origins allowed above. This is
# especially important when HTTPS is terminated by Nginx or another proxy.
CSRF_TRUSTED_ORIGINS = csv_environment(
    'CSRF_TRUSTED_ORIGINS',
    ','.join(CORS_ALLOWED_ORIGINS),
)

# DRF configuration
REST_FRAMEWORK = {
    'DEFAULT_AUTHENTICATION_CLASSES': (
        'app.common.authentication.ClerkAuthentication',
    ),
    'DEFAULT_PERMISSION_CLASSES': (
        'rest_framework.permissions.IsAuthenticated',
    ),
    'EXCEPTION_HANDLER': 'app.common.handlers.custom_exception_handler',
    'DEFAULT_SCHEMA_CLASS': 'drf_spectacular.openapi.AutoSchema',
    'DEFAULT_THROTTLE_CLASSES': (
        'rest_framework.throttling.AnonRateThrottle',
        'rest_framework.throttling.UserRateThrottle',
        'app.common.throttling.PersistentScopedRateThrottle',
    ),
    'DEFAULT_THROTTLE_RATES': {
        'anon': os.getenv('THROTTLE_ANON_RATE', '120/min'),
        'user': os.getenv('THROTTLE_USER_RATE', '300/min'),
        'reviews': os.getenv('THROTTLE_REVIEW_RATE', '50/hour'),
        'contact': os.getenv('THROTTLE_CONTACT_RATE', '100/hour'),
        'customization': os.getenv('THROTTLE_CUSTOMIZATION_RATE', '100/hour'),
        'uploads': os.getenv('THROTTLE_UPLOAD_RATE', '600/hour'),
        # Catalog uploads are a separate bucket from public customization
        # uploads. 100 products with up to 12 images need more than the
        # public hourly cap, including replacements during one work session.
        'admin_uploads': os.getenv('THROTTLE_ADMIN_UPLOAD_RATE', '5000/hour'),
        'clerk_webhook': os.getenv('THROTTLE_WEBHOOK_RATE', '300/min'),
        'auth': os.getenv('THROTTLE_AUTH_RATE', '30/min'),
    },
}

SPECTACULAR_SETTINGS = {
    'TITLE': 'Divine Stone Gallery API',
    'DESCRIPTION': 'Catalogue, enquiries and secure gallery administration API.',
    'VERSION': '1.0.0',
    'SERVE_INCLUDE_SCHEMA': False,
}

# Clerk authentication and authorization
CLERK_SECRET_KEY = optional_environment('CLERK_SECRET_KEY')
CLERK_WEBHOOK_SECRET = optional_environment('CLERK_WEBHOOK_SECRET')
CLERK_JWT_ISSUER = optional_environment('CLERK_JWT_ISSUER').rstrip('/')
CLERK_JWT_KEY = optional_environment('CLERK_JWT_KEY')
CLERK_JWT_AUDIENCE = optional_environment('CLERK_JWT_AUDIENCE')
CLERK_AUTHORIZED_PARTIES = set(csv_environment(
    'CLERK_AUTHORIZED_PARTIES',
    _DEFAULT_CLERK_AUTHORIZED_PARTIES,
))
CLERK_JWKS_TIMEOUT_SECONDS = float(os.getenv('CLERK_JWKS_TIMEOUT_SECONDS', '5'))
CLERK_JWT_LEEWAY_SECONDS = int(os.getenv('CLERK_JWT_LEEWAY_SECONDS', '5'))
ADMIN_EMAILS = {
    email.lower()
    for email in csv_environment('ADMIN_EMAILS', 'divinestonegallery@gmail.com')
}
CLERK_INVITATION_REDIRECT_URL = os.getenv(
    'CLERK_INVITATION_REDIRECT_URL',
    _DEFAULT_INVITATION_REDIRECT_URL,
)

# Cloudflare R2
R2_ACCESS_KEY_ID = optional_environment('R2_ACCESS_KEY_ID')
R2_SECRET_ACCESS_KEY = optional_environment('R2_SECRET_ACCESS_KEY')
R2_BUCKET_NAME = optional_environment('R2_BUCKET_NAME')
R2_ENDPOINT = optional_environment('R2_ENDPOINT')
R2_PUBLIC_BASE_URL = optional_environment('R2_PUBLIC_BASE_URL')
R2_UPLOAD_URL_TTL_SECONDS = int(os.getenv('R2_UPLOAD_URL_TTL_SECONDS', '600'))
R2_UPLOAD_SESSION_TTL_MINUTES = int(os.getenv('R2_UPLOAD_SESSION_TTL_MINUTES', '30'))
R2_FINALIZATION_TTL_MINUTES = int(os.getenv('R2_FINALIZATION_TTL_MINUTES', '10'))
R2_MAX_IMAGE_BYTES = int(os.getenv('R2_MAX_IMAGE_BYTES', str(10 * 1024 * 1024)))
R2_MAX_PRODUCT_IMAGES = int(os.getenv('R2_MAX_PRODUCT_IMAGES', '12'))
R2_MIN_IMAGE_WIDTH = int(os.getenv('R2_MIN_IMAGE_WIDTH', '400'))
R2_MIN_IMAGE_HEIGHT = int(os.getenv('R2_MIN_IMAGE_HEIGHT', '400'))
R2_MAX_IMAGE_WIDTH = int(os.getenv('R2_MAX_IMAGE_WIDTH', '8000'))
R2_MAX_IMAGE_HEIGHT = int(os.getenv('R2_MAX_IMAGE_HEIGHT', '8000'))
R2_ALLOWED_IMAGE_TYPES = set(csv_environment(
    'R2_ALLOWED_IMAGE_TYPES',
    'image/jpeg,image/png,image/webp',
))
BACKUP_R2_PREFIX = os.getenv('BACKUP_R2_PREFIX', 'database-backups')
BACKUP_R2_BUCKET_NAME = optional_environment('BACKUP_R2_BUCKET_NAME')
BACKUP_RETENTION_DAYS = int(os.getenv('BACKUP_RETENTION_DAYS', '30'))
AUDIT_LOG_RETENTION_DAYS = int(os.getenv('AUDIT_LOG_RETENTION_DAYS', '365'))
ERROR_LOG_RETENTION_DAYS = int(os.getenv('ERROR_LOG_RETENTION_DAYS', '90'))
WEBHOOK_EVENT_RETENTION_DAYS = int(os.getenv('WEBHOOK_EVENT_RETENTION_DAYS', '30'))
UPLOAD_SESSION_RETENTION_DAYS = int(os.getenv('UPLOAD_SESSION_RETENTION_DAYS', '30'))

# Request and deployment security.
DATA_UPLOAD_MAX_MEMORY_SIZE = int(os.getenv('DATA_UPLOAD_MAX_MEMORY_SIZE', str(2 * 1024 * 1024)))
FILE_UPLOAD_MAX_MEMORY_SIZE = DATA_UPLOAD_MAX_MEMORY_SIZE
SECURE_PROXY_SSL_HEADER = ('HTTP_X_FORWARDED_PROTO', 'https')
SECURE_SSL_REDIRECT = False if (DEBUG or IS_TESTING) else boolean_environment('SECURE_SSL_REDIRECT', True)
SESSION_COOKIE_SECURE = boolean_environment('SESSION_COOKIE_SECURE', not DEBUG)
CSRF_COOKIE_SECURE = boolean_environment('CSRF_COOKIE_SECURE', not DEBUG)
SECURE_CONTENT_TYPE_NOSNIFF = True
X_FRAME_OPTIONS = 'DENY'
SECURE_REFERRER_POLICY = 'strict-origin-when-cross-origin'
SECURE_HSTS_SECONDS = 0 if (DEBUG or IS_TESTING) else int(os.getenv('SECURE_HSTS_SECONDS', '31536000'))
SECURE_HSTS_INCLUDE_SUBDOMAINS = boolean_environment('SECURE_HSTS_INCLUDE_SUBDOMAINS', not DEBUG)
SECURE_HSTS_PRELOAD = boolean_environment('SECURE_HSTS_PRELOAD', not DEBUG)

CACHES = {
    'default': {
        'BACKEND': 'django.core.cache.backends.locmem.LocMemCache',
        'LOCATION': 'divine-stone-gallery-api',
    }
}

HOME_CACHE_TTL = int(os.getenv('HOME_CACHE_TTL', '60'))
CATALOG_CACHE_TTL = int(os.getenv('CATALOG_CACHE_TTL', '60'))
TAXONOMY_CACHE_TTL = int(os.getenv('TAXONOMY_CACHE_TTL', '300'))

LOGGING = {
    'version': 1,
    'disable_existing_loggers': False,
    'formatters': {
        'structured': {
            'format': 'time={asctime} level={levelname} logger={name} message={message}',
            'style': '{',
        },
    },
    'handlers': {
        'console': {'class': 'logging.StreamHandler', 'formatter': 'structured'},
        'discard': {'class': 'logging.NullHandler'},
    },
    # runserver formats the raw request line (including its query) before logging.
    'loggers': {'django.server': {'handlers': ['discard'], 'propagate': False}},
    'root': {'handlers': ['console'], 'level': os.getenv('LOG_LEVEL', 'INFO')},
}

# Transactional email. The key, sender, and receipt template all come from the
# environment. An empty value means that send is skipped.
RESEND_API_KEY = optional_environment('RESEND_API_KEY')
RESEND_FROM_EMAIL = os.getenv('RESEND_FROM_EMAIL', '').strip()
RESEND_ORDER_RECEIPT_TEMPLATE_ID = os.getenv('RESEND_ORDER_RECEIPT_TEMPLATE_ID', '').strip()
if IS_TESTING and not RESEND_FROM_EMAIL:
    # The suite uses the in-memory backend. This is not a Resend account.
    RESEND_FROM_EMAIL = 'notifications@example.com'
# Comma-separated operational recipients. Empty means a lead failure is logged
# and stored, and no email is attempted. This is not ADMIN_EMAILS.
LEAD_FAILURE_NOTIFICATION_EMAILS = [] if IS_TESTING else csv_environment(
    'LEAD_FAILURE_NOTIFICATION_EMAILS',
    '',
)
LEAD_FAILURE_ALERT_RETENTION_DAYS = int(os.getenv(
    'LEAD_FAILURE_ALERT_RETENTION_DAYS',
    str(ERROR_LOG_RETENTION_DAYS),
))
# Tests always use the in-memory backend so a configured Resend key cannot
# send mail from the suite. Production uses Resend for plain-text operational
# mail. Order receipts keep their own template client.
if IS_TESTING:
    EMAIL_BACKEND = 'django.core.mail.backends.locmem.EmailBackend'
else:
    EMAIL_BACKEND = os.getenv(
        'EMAIL_BACKEND',
        'app.integrations.resend.backend.ResendEmailBackend',
    )
DEFAULT_FROM_EMAIL = RESEND_FROM_EMAIL

# AI Integration
GEMINI_API_KEY = optional_environment('GEMINI_API_KEY')

# Google Ads lead-form webhook. Set a different value in each environment.
# Placeholder only: GOOGLE_ADS_LEAD_WEBHOOK_KEY=replace-with-google-ads-webhook-key
# No default is provided. An empty value rejects inbound lead delivery.
GOOGLE_ADS_LEAD_WEBHOOK_KEY = optional_environment('GOOGLE_ADS_LEAD_WEBHOOK_KEY')

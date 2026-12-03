import uuid
from datetime import timedelta
from unittest.mock import patch

from django.test import RequestFactory, TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from app.common.middlewares.logging_middleware import ObservabilityMiddleware
from app.common.models import APIErrorLog, UploadSession
from app.common.services.upload_service import UploadService
from app.contactus.models import CustomizeRequest
from app.contactus.repositories.contactus_repository import ContactUsRepository
from app.leads.models import Lead, LeadFailureAlert
from app.leads.tests.helpers import create_account


SENTINEL = 'campaign-sentinel-private'


@override_settings(ROOT_URLCONF='divine_main.urls_consumer')
class WebsiteIngressTests(TestCase):
    def setUp(self):
        self.client = APIClient()

    def test_error_metadata_excludes_exception_text_and_query(self):
        request = RequestFactory().post('/api/v1/contact/message?secret=' + SENTINEL)

        def fail(_request):
            raise RuntimeError(SENTINEL)

        with self.assertRaises(RuntimeError):
            ObservabilityMiddleware(fail)(request)
        error = APIErrorLog.objects.get()
        self.assertEqual(error.path, '/api/v1/contact/message')
        self.assertEqual(error.error_type, 'RuntimeError')
        self.assertNotIn(SENTINEL, error.message)

    def test_customization_upload_claim_rollback_and_retry(self):
        customer = create_account('buyer@example.test', role='customer')
        self.client.force_authenticate(user=customer)
        key = 'customization-references/' + uuid.uuid4().hex + '.jpg'
        session = UploadSession.objects.create(
            object_key=key, purpose='customization_reference', created_by=customer,
            expected_size=100, expected_content_type='image/jpeg',
            expires_at=timezone.now() + timedelta(minutes=10),
        )
        url = '/api/v1/contact/customize'
        payload = dict(city='Jaipur', description='Marble statue', email=customer.email,
                       utm_source=['invalid', SENTINEL], reference_object_key=key,
                       submission_id=str(uuid.uuid4()))
        with (
            patch.object(UploadService, 'inspect_image', return_value=(None, {})),
            patch.object(UploadService, 'public_url', return_value='https://example.test/image.jpg'),
        ):
            with (
                patch.object(ContactUsRepository, 'create_customize', side_effect=RuntimeError('write failed')),
                self.assertLogs(level='ERROR') as logs,
                self.assertRaises(RuntimeError),
            ):
                self.client.post(url, payload, format='json')
            self.assertNotIn(SENTINEL, '\n'.join(logs.output))
            self.assertNotIn(SENTINEL, repr(list(LeadFailureAlert.objects.values())))
            session.refresh_from_db()
            self.assertEqual(session.status, UploadSession.Status.PENDING)
            self.assertFalse(Lead.objects.exists())
            self.assertFalse(CustomizeRequest.objects.exists())
            response = self.client.post(url, payload, format='json')
        self.assertEqual(response.status_code, 201, response.content)
        session.refresh_from_db()
        self.assertEqual(session.status, UploadSession.Status.ATTACHED)
        self.assertEqual(CustomizeRequest.objects.get().reference_object_key, key)

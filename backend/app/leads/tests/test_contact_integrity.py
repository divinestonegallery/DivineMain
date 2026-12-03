from django.db import IntegrityError, connection, transaction
from django.test import TestCase

from app.leads.models import Lead
from app.leads.services.lead_service import LeadService


class LeadContactIntegrityTests(TestCase):
    def test_valid_direct_inserts(self):
        for email, phone in [
            ('buyer@example.com', ''), ('', '+919876543210'),
            ('buyer@example.com', '+919876543210'), ('', '١٢٣٤٥٦٧٨'),
        ]:
            with self.subTest(email=email, phone=phone):
                lead = Lead.objects.create(email=email, phone=phone)
                lead.refresh_from_db()
                self.assertEqual((lead.email, lead.phone), (email, phone))

    def test_invalid_direct_inserts(self):
        for email, phone in [('', ''), (' \t', '\r\n'), ('\u00a0', '\u2003'), ('', '+ -'), ('', 'unknown')]:
            with self.subTest(email=email, phone=phone):
                with self.assertRaises(IntegrityError) as raised, transaction.atomic():
                    Lead.objects.create(email=email, phone=phone)
                self.assertEqual(raised.exception.__cause__.diag.constraint_name, 'lead_contact_present')

    def test_nulls_violate_existing_not_null_columns(self):
        with self.assertRaises(IntegrityError) as raised, transaction.atomic():
            Lead.objects.create(email=None, phone=None)
        self.assertEqual(raised.exception.__cause__.pgcode, '23502')

    def test_queryset_update_cannot_clear_last_contact(self):
        lead = Lead.objects.create(email='buyer@example.com')
        with self.assertRaises(IntegrityError), transaction.atomic():
            Lead.objects.filter(pk=lead.pk).update(email='')
        lead.refresh_from_db()
        self.assertEqual(lead.email, 'buyer@example.com')

    def test_adding_constraint_preserves_existing_record(self):
        constraint = next(c for c in Lead._meta.constraints if c.name == 'lead_contact_present')
        with connection.schema_editor() as editor:
            editor.remove_constraint(Lead, constraint)
            lead = Lead.objects.create(email='Legacy@Example.com', phone='')
            # PostgreSQL requires deferred FK checks to finish before table DDL.
            editor.execute('SET CONSTRAINTS ALL IMMEDIATE')
            editor.add_constraint(Lead, constraint)
        lead.refresh_from_db()
        self.assertEqual((lead.email, lead.phone), ('Legacy@Example.com', ''))

    def test_intake_services_reject_missing_contact_before_writing(self):
        for intake in (LeadService.record_website_enquiry, LeadService.create_provider_lead):
            self.assertEqual(intake({}), ('Provide an email address or phone number.', None))
        self.assertFalse(Lead.objects.exists())

from django.core.validators import RegexValidator
from rest_framework import serializers

from app.leads.constants import CONTACT_TOUCHPOINTS, TOUCHPOINT_CUSTOM


_UTM_LABEL = RegexValidator(r'^[\w.\- ]{1,120}$')
_FORBIDDEN_INTAKE_FIELDS = {
    'assigned_to',
    'created_by',
    'source',
    'role',
    'status',
    'owner',
    'permissions',
    'follow_up_at',
}


class OptionalCampaignField(serializers.CharField):
    """Malformed optional metadata must never reject an otherwise valid enquiry."""

    def run_validation(self, data=serializers.empty):
        if data is not serializers.empty and not isinstance(data, str):
            return ''
        try:
            return super().run_validation(data)
        except serializers.ValidationError:
            return ''


def clean_landing_path(value):
    if value in (None, ''):
        return ''
    cleaned = str(value).strip().split('?', 1)[0].split('#', 1)[0]
    if not cleaned.startswith('/') or cleaned.startswith('//') or '://' in cleaned or '\\' in cleaned or any(char.isspace() for char in cleaned):
        return ''
    return cleaned[:200]


def reject_privileged_intake_fields(initial_data):
    blocked = _FORBIDDEN_INTAKE_FIELDS.intersection(getattr(initial_data, 'keys', lambda: [])())
    if blocked:
        raise serializers.ValidationError('Lead assignment and internal fields cannot be set from the website.')


class WebsiteAttributionSerializer(serializers.Serializer):
    submission_id = serializers.UUIDField(required=False, allow_null=True)
    landing_path = OptionalCampaignField(max_length=200, required=False, allow_blank=True)
    utm_source = OptionalCampaignField(validators=[_UTM_LABEL], required=False, allow_blank=True)
    utm_medium = OptionalCampaignField(validators=[_UTM_LABEL], required=False, allow_blank=True)
    utm_campaign = OptionalCampaignField(validators=[_UTM_LABEL], required=False, allow_blank=True)
    utm_term = OptionalCampaignField(validators=[_UTM_LABEL], required=False, allow_blank=True)
    utm_content = OptionalCampaignField(validators=[_UTM_LABEL], required=False, allow_blank=True)

    def validate_landing_path(self, value):
        return clean_landing_path(value)

    def validate(self, attrs):
        reject_privileged_intake_fields(self.initial_data)
        return attrs


def attribution_from(data):
    submission_id = data.get('submission_id')
    return {
        'submission_key': str(submission_id) if submission_id else None,
        'landing_path': data.get('landing_path') or '',
        'utm_source': data.get('utm_source') or '',
        'utm_medium': data.get('utm_medium') or '',
        'utm_campaign': data.get('utm_campaign') or '',
        'utm_term': data.get('utm_term') or '',
        'utm_content': data.get('utm_content') or '',
    }


CONTACT_TOUCHPOINT_CHOICES = CONTACT_TOUCHPOINTS
CUSTOM_TOUCHPOINT = TOUCHPOINT_CUSTOM

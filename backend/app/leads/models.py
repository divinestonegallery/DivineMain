import uuid

from django.db import models

from app.accounts.models import Employee, User
from app.common.models import BaseModel
from app.leads.constants import (
    LEAD_SOURCES,
    LEAD_SOURCE_MANUAL,
    LEAD_SOURCE_ORDER,
    LEAD_STATUSES,
    LEAD_STATUS_NEW,
    LEAD_STATUS_ORDER,
    LEAD_TOUCHPOINT_ORDER,
    NOTIFICATION_ASSIGNED,
    NOTIFICATION_FOLLOW_UP_DUE,
)


class StaffSecurityGroup(BaseModel):
    """Named set of LMS permission codes assigned to staff accounts."""

    code = models.CharField(max_length=40, unique=True)
    name = models.CharField(max_length=80, unique=True)
    description = models.CharField(max_length=255, blank=True)
    is_system = models.BooleanField(default=False)

    class Meta:
        ordering = ['name']

    def __str__(self):
        return self.name


class StaffGroupPermission(BaseModel):
    group = models.ForeignKey(
        StaffSecurityGroup,
        related_name='permissions',
        on_delete=models.CASCADE,
    )
    code = models.CharField(max_length=64)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=('group', 'code'),
                name='unique_staff_group_permission',
            ),
        ]


class StaffGroupMembership(BaseModel):
    employee = models.ForeignKey(
        Employee,
        related_name='staff_group_memberships',
        on_delete=models.CASCADE,
    )
    group = models.ForeignKey(
        StaffSecurityGroup,
        related_name='memberships',
        on_delete=models.CASCADE,
    )

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=('employee', 'group'),
                name='unique_staff_group_membership',
            ),
        ]


# PostgreSQL regexes for Python strip() whitespace and isdigit() characters.
# Explicit ranges keep presence checks independent of the database locale.
CONTACT_EMAIL_CONTENT = (
    r'[^\u0009-\u000D\u001C-\u0020\u0085\u00A0\u1680\u2000-\u200A\u2028-\u2029\u202F\u205F\u3000'
    r']'
)
CONTACT_PHONE_DIGIT = (
    r'[0-9\u00B2-\u00B3\u00B9\u0660-\u0669\u06F0-\u06F9\u07C0-\u07C9\u0966-\u096F\u09E6-\u09EF'
    r'\u0A66-\u0A6F\u0AE6-\u0AEF\u0B66-\u0B6F\u0BE6-\u0BEF\u0C66-\u0C6F\u0CE6-\u0CEF\u0D66-'
    r'\u0D6F\u0DE6-\u0DEF\u0E50-\u0E59\u0ED0-\u0ED9\u0F20-\u0F29\u1040-\u1049\u1090-\u1099\u1369'
    r'-\u1371\u17E0-\u17E9\u1810-\u1819\u1946-\u194F\u19D0-\u19DA\u1A80-\u1A89\u1A90-\u1A99'
    r'\u1B50-\u1B59\u1BB0-\u1BB9\u1C40-\u1C49\u1C50-\u1C59\u2070\u2074-\u2079\u2080-\u2089\u2460'
    r'-\u2468\u2474-\u247C\u2488-\u2490\u24EA\u24F5-\u24FD\u24FF\u2776-\u277E\u2780-\u2788\u278A'
    r'-\u2792\uA620-\uA629\uA8D0-\uA8D9\uA900-\uA909\uA9D0-\uA9D9\uA9F0-\uA9F9\uAA50-\uAA59'
    r'\uABF0-\uABF9\uFF10-\uFF19\U000104A0-\U000104A9\U00010A40-\U00010A43\U00010D30-\U00010D39'
    r'\U00010E60-\U00010E68\U00011052-\U0001105A\U00011066-\U0001106F\U000110F0-\U000110F9'
    r'\U00011136-\U0001113F\U000111D0-\U000111D9\U000112F0-\U000112F9\U00011450-\U00011459'
    r'\U000114D0-\U000114D9\U00011650-\U00011659\U000116C0-\U000116C9\U00011730-\U00011739'
    r'\U000118E0-\U000118E9\U00011950-\U00011959\U00011C50-\U00011C59\U00011D50-\U00011D59'
    r'\U00011DA0-\U00011DA9\U00011F50-\U00011F59\U00016A60-\U00016A69\U00016AC0-\U00016AC9'
    r'\U00016B50-\U00016B59\U0001D7CE-\U0001D7FF\U0001E140-\U0001E149\U0001E2F0-\U0001E2F9'
    r'\U0001E4F0-\U0001E4F9\U0001E950-\U0001E959\U0001F100-\U0001F10A\U0001FBF0-\U0001FBF9]'
)


class Lead(BaseModel):
    uid = models.UUIDField(default=uuid.uuid4, unique=True, editable=False)
    name = models.CharField(max_length=255)
    email = models.EmailField(blank=True)
    phone = models.CharField(max_length=32, blank=True)
    city = models.CharField(max_length=100, blank=True)
    summary = models.TextField()
    source = models.CharField(max_length=32, choices=LEAD_SOURCES, default=LEAD_SOURCE_MANUAL, db_index=True)
    touchpoint = models.CharField(max_length=32, blank=True, default='')
    utm_source = models.CharField(max_length=120, blank=True, default='')
    utm_medium = models.CharField(max_length=120, blank=True, default='')
    utm_campaign = models.CharField(max_length=120, blank=True, default='')
    utm_term = models.CharField(max_length=120, blank=True, default='')
    utm_content = models.CharField(max_length=120, blank=True, default='')
    landing_path = models.CharField(max_length=200, blank=True, default='')
    external_id = models.CharField(max_length=255, blank=True, null=True)
    status = models.CharField(max_length=20, choices=LEAD_STATUSES, default=LEAD_STATUS_NEW)
    user = models.ForeignKey(
        User,
        related_name='owned_leads',
        on_delete=models.SET_NULL,
        blank=True,
        null=True,
    )
    assigned_to = models.ForeignKey(
        Employee,
        related_name='assigned_leads',
        on_delete=models.SET_NULL,
        blank=True,
        null=True,
    )
    created_by = models.ForeignKey(
        User,
        related_name='created_leads',
        on_delete=models.SET_NULL,
        blank=True,
        null=True,
    )
    created_by_employee = models.ForeignKey(
        Employee,
        related_name='created_leads',
        on_delete=models.SET_NULL,
        blank=True,
        null=True,
    )
    follow_up_at = models.DateTimeField(blank=True, null=True)
    # Set equal to follow_up_at after a reminder is sent. Cleared when the
    # follow-up time changes so the next due time can notify exactly once.
    follow_up_notified_at = models.DateTimeField(blank=True, null=True)
    lost_reason = models.CharField(max_length=500, blank=True)

    class Meta:
        ordering = ['-created_at', '-id']
        indexes = [
            models.Index(fields=['status'], name='lead_status_idx'),
            models.Index(fields=['follow_up_at'], name='lead_follow_up_idx'),
            models.Index(fields=['email'], name='lead_email_idx'),
            models.Index(fields=['phone'], name='lead_phone_idx'),
        ]
        constraints = [
            models.CheckConstraint(
                name='lead_contact_present',
                check=(
                    models.Q(email__isnull=False, email__regex=CONTACT_EMAIL_CONTENT)
                    | models.Q(phone__isnull=False, phone__regex=CONTACT_PHONE_DIGIT)
                ),
            ),
            models.UniqueConstraint(
                fields=('source', 'external_id'),
                condition=models.Q(external_id__isnull=False),
                name='lead_source_external_uniq',
            ),
            models.CheckConstraint(
                check=models.Q(status__in=LEAD_STATUS_ORDER),
                name='lead_status_valid',
            ),
            models.CheckConstraint(
                check=models.Q(source__in=LEAD_SOURCE_ORDER),
                name='lead_source_valid',
            ),
            models.CheckConstraint(
                check=models.Q(touchpoint='') | models.Q(touchpoint__in=LEAD_TOUCHPOINT_ORDER),
                name='lead_touchpoint_valid',
            ),
        ]

    def __str__(self):
        return f'{self.name} ({self.uid})'


class LeadNote(BaseModel):
    lead = models.ForeignKey(Lead, related_name='notes', on_delete=models.CASCADE)
    author = models.ForeignKey(
        Employee,
        related_name='lead_notes',
        on_delete=models.SET_NULL,
        blank=True,
        null=True,
    )
    body = models.TextField()

    class Meta:
        ordering = ['created_at', 'id']


class LeadActivity(BaseModel):
    lead = models.ForeignKey(Lead, related_name='activities', on_delete=models.CASCADE)
    actor = models.ForeignKey(
        Employee,
        related_name='lead_activities',
        on_delete=models.SET_NULL,
        blank=True,
        null=True,
    )
    action = models.CharField(max_length=40)
    field_name = models.CharField(max_length=40, blank=True)
    old_value = models.CharField(max_length=500, blank=True)
    new_value = models.CharField(max_length=500, blank=True)

    class Meta:
        ordering = ['-created_at', '-id']


class LeadNotification(BaseModel):
    recipient = models.ForeignKey(
        Employee,
        related_name='lead_notifications',
        on_delete=models.CASCADE,
    )
    lead = models.ForeignKey(
        Lead,
        related_name='notifications',
        on_delete=models.CASCADE,
    )
    kind = models.CharField(
        max_length=32,
        choices=(
            (NOTIFICATION_ASSIGNED, 'Assigned'),
            (NOTIFICATION_FOLLOW_UP_DUE, 'Follow-up due'),
        ),
    )
    title = models.CharField(max_length=120)
    message = models.CharField(max_length=255)
    read_at = models.DateTimeField(blank=True, null=True)

    class Meta:
        ordering = ['-created_at', '-id']
        indexes = [
            models.Index(fields=['recipient', 'read_at'], name='lead_notification_read_idx'),
        ]


class LeadFailureAlert(BaseModel):
    """One operational record for a failed lead write.

    This is not an in-app sales reminder. LeadNotification stays the
    assignment and follow-up inbox. A row here can exist when no lead was
    saved. The fingerprint is unique so two workers cannot both become the
    sender for the same failure.
    """

    STATUS_PENDING = 'pending'
    STATUS_SENDING = 'sending'
    STATUS_SENT = 'sent'
    STATUS_FAILED = 'failed'
    STATUS_UNCONFIGURED = 'unconfigured'
    DELIVERY_STATUSES = (
        (STATUS_PENDING, 'Pending'),
        (STATUS_SENDING, 'Sending'),
        (STATUS_SENT, 'Sent'),
        (STATUS_FAILED, 'Failed'),
        (STATUS_UNCONFIGURED, 'Unconfigured'),
    )

    fingerprint = models.CharField(max_length=64, unique=True)
    source = models.CharField(max_length=40)
    flow = models.CharField(max_length=64)
    operation = models.CharField(max_length=120)
    stage = models.CharField(max_length=40)
    error_category = models.CharField(max_length=80)
    external_reference = models.CharField(max_length=255, blank=True, default='')
    safe_error_summary = models.CharField(max_length=500, blank=True, default='')
    first_occurred_at = models.DateTimeField()
    last_occurred_at = models.DateTimeField()
    occurrence_count = models.PositiveIntegerField(default=1)
    suppressed_count = models.PositiveIntegerField(default=0)
    delivery_status = models.CharField(max_length=20, choices=DELIVERY_STATUSES, default=STATUS_PENDING)
    last_attempt_at = models.DateTimeField(blank=True, null=True)
    request_id = models.CharField(max_length=64, blank=True, default='')

    class Meta:
        ordering = ['-last_occurred_at', '-id']
        indexes = [
            models.Index(fields=['delivery_status', 'first_occurred_at'], name='lead_failure_delivery_idx'),
            models.Index(fields=['created_at'], name='lead_failure_created_idx'),
        ]

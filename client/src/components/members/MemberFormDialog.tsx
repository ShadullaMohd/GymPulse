import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import {
  createMemberSchema,
  GENDER_OPTIONS,
  getTodayInTimezone,
  type CreateMemberInput,
} from '@fitledger/shared';
import { useAuth } from '@/contexts/AuthContext';
import { useCreateMember, useUpdateMember } from '@/hooks/useMembers';
import { ApiClientError } from '@/services/apiClient';
import type { MemberProfileDto } from '@/types/domain';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';

interface MemberFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  existingMember?: MemberProfileDto['member'];
  onCreated?: (memberId: string) => void;
}

export function MemberFormDialog({
  open,
  onOpenChange,
  existingMember,
  onCreated,
}: MemberFormDialogProps) {
  const { gym } = useAuth();
  const isEdit = Boolean(existingMember);
  const createMutation = useCreateMember();
  const updateMutation = useUpdateMember(existingMember?.id ?? '');
  const [serverError, setServerError] = useState<string | null>(null);
  const todayIso = getTodayInTimezone(gym?.timezone || 'Asia/Kolkata');

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CreateMemberInput>({
    resolver: zodResolver(createMemberSchema),
    defaultValues: {
      fullName: '',
      phone: '',
      email: '',
      gender: '',
      dateOfBirth: '',
      address: '',
      emergencyContactName: '',
      emergencyContactPhone: '',
      joiningDate: todayIso,
      notes: '',
      whatsappOptIn: true,
    },
  });

  useEffect(() => {
    if (!open) return;
    setServerError(null);
    if (existingMember) {
      reset({
        fullName: existingMember.fullName,
        phone: existingMember.phone,
        email: existingMember.email ?? '',
        gender: existingMember.gender ?? '',
        dateOfBirth: existingMember.dateOfBirth ?? '',
        address: existingMember.address ?? '',
        emergencyContactName: existingMember.emergencyContactName ?? '',
        emergencyContactPhone: existingMember.emergencyContactPhone ?? '',
        joiningDate: existingMember.joiningDate,
        notes: existingMember.notes ?? '',
        whatsappOptIn: existingMember.whatsappOptIn && !existingMember.whatsappOptedOut,
      });
    } else {
      reset({
        fullName: '',
        phone: '',
        email: '',
        gender: '',
        dateOfBirth: '',
        address: '',
        emergencyContactName: '',
        emergencyContactPhone: '',
        joiningDate: todayIso,
        notes: '',
        whatsappOptIn: true,
      });
    }
  }, [open, existingMember, reset, todayIso]);

  const onSubmit = async (values: CreateMemberInput) => {
    setServerError(null);
    try {
      if (isEdit && existingMember) {
        await updateMutation.mutateAsync({
          ...values,
          whatsappOptedOut: values.whatsappOptIn === false,
        });
        toast.success('Member updated successfully');
        onOpenChange(false);
      } else {
        const res = await createMutation.mutateAsync(values);
        toast.success(`Member ${res.data.memberCode} created successfully`);
        onOpenChange(false);
        onCreated?.(res.data.id);
      }
    } catch (err) {
      const msg = err instanceof ApiClientError ? err.message : 'Failed to save member';
      setServerError(msg);
      toast.error(msg);
    }
  };

  const pending = isSubmitting || createMutation.isPending || updateMutation.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent maxWidthClass="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{isEdit ? 'Edit Member Details' : 'Add New Member'}</DialogTitle>
          <DialogDescription>
            {isEdit
              ? 'Update contact details, preferences, and profile notes.'
              : 'Register a member into your gym directory. You can assign a plan right after.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          {serverError ? (
            <div className="rounded-lg border border-tone-danger-border bg-tone-danger-bg px-3.5 py-2.5 text-sm text-tone-danger-fg">
              {serverError}
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="fullName">Full Name *</Label>
              <Input id="fullName" placeholder="e.g. Rohan Sharma" {...register('fullName')} />
              {errors.fullName ? (
                <p className="text-xs text-tone-danger-fg">{errors.fullName.message}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="phone">Phone Number *</Label>
              <Input id="phone" placeholder="9876543210" {...register('phone')} />
              {errors.phone ? (
                <p className="text-xs text-tone-danger-fg">{errors.phone.message}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="email">Email (Optional)</Label>
              <Input id="email" type="email" placeholder="member@example.in" {...register('email')} />
              {errors.email ? (
                <p className="text-xs text-tone-danger-fg">{errors.email.message}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="joiningDate">Joining Date *</Label>
              <Input id="joiningDate" type="date" {...register('joiningDate')} />
              {errors.joiningDate ? (
                <p className="text-xs text-tone-danger-fg">{errors.joiningDate.message}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="gender">Gender</Label>
              <Select id="gender" {...register('gender')}>
                <option value="">Prefer not to specify</option>
                {GENDER_OPTIONS.map((g) => (
                  <option key={g} value={g}>
                    {g.replaceAll('_', ' ')}
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="dateOfBirth">Date of Birth</Label>
              <Input id="dateOfBirth" type="date" {...register('dateOfBirth')} />
              {errors.dateOfBirth ? (
                <p className="text-xs text-tone-danger-fg">{errors.dateOfBirth.message}</p>
              ) : null}
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="address">Address</Label>
              <Input id="address" placeholder="Street, locality, city" {...register('address')} />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="emergencyContactName">Emergency Contact Name</Label>
              <Input
                id="emergencyContactName"
                placeholder="Parent or spouse name"
                {...register('emergencyContactName')}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="emergencyContactPhone">Emergency Contact Phone</Label>
              <Input
                id="emergencyContactPhone"
                placeholder="9876500000"
                {...register('emergencyContactPhone')}
              />
              {errors.emergencyContactPhone ? (
                <p className="text-xs text-tone-danger-fg">{errors.emergencyContactPhone.message}</p>
              ) : null}
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="notes">Notes</Label>
              <Textarea
                id="notes"
                placeholder="Fitness goals, medical notes, trainer assignment..."
                {...register('notes')}
              />
            </div>

            <div className="sm:col-span-2 flex items-center gap-2.5 rounded-lg border border-line bg-surface-subtle px-3.5 py-2.5">
              <input
                id="whatsappOptIn"
                type="checkbox"
                className="h-4 w-4 rounded border-line accent-brand"
                {...register('whatsappOptIn')}
              />
              <Label htmlFor="whatsappOptIn" className="font-normal text-sm text-ink-body cursor-pointer">
                Member opted in to receive WhatsApp membership expiry reminders
              </Label>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? 'Saving...' : isEdit ? 'Save Changes' : 'Create Member'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

import { UseFormRegister, FieldErrors } from 'react-hook-form';
import { FormField } from './form-field';
import { ProfileFormData } from '@/lib/validations/profile';

type ProfilePasswordFieldProps = {
  register: UseFormRegister<ProfileFormData>;
  errors: FieldErrors<ProfileFormData>;
};

// 🔒 Password fields: the current password is required to set a new one (Better Auth verifies it)
export function ProfilePasswordField({ register, errors }: ProfilePasswordFieldProps) {
  return (
    <>
      <FormField
        name="currentPassword"
        label="رمز عبور فعلی (فقط برای تغییر رمز)"
        type="password"
        placeholder="رمز فعلی خود را وارد کنید"
        register={register}
        errors={errors}
        isEditMode={true}
      />
      <FormField
        name="password"
        label="رمز عبور جدید (اختیاری)"
        type="password"
        placeholder="برای تغییر وارد کنید"
        register={register}
        errors={errors}
        isEditMode={true}
        hint="حداقل ۸ کاراکتر شامل حروف و اعداد"
      />
    </>
  );
}

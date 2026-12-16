import type { CreateSessionInput, SessionScheduleFormValues } from '../types/session';
import type { LoginCredentials, RegisterPayload } from '../types/auth';

export interface ValidationErrors<T extends string = string> {
  [key: string]: T | undefined;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateEmail(email: string): string | undefined {
  if (!email.trim()) {
    return 'Email address is required.';
  }
  if (!EMAIL_PATTERN.test(email.trim())) {
    return 'Enter a valid email address.';
  }
  return undefined;
}

export function validatePasswordStrength(password: string): string | undefined {
  if (!password) {
    return 'Password is required.';
  }
  if (password.length < 8) {
    return 'Password must be at least 8 characters.';
  }
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    return 'Include at least one letter and one number.';
  }
  return undefined;
}

export function validateLoginForm(values: LoginCredentials): ValidationErrors {
  const errors: ValidationErrors = {};

  const emailErr = validateEmail(values.email);
  if (emailErr) errors.email = emailErr;

  if (!values.password) {
    errors.password = 'Password is required.';
  } else if (values.password.length < 8) {
    errors.password = 'Password must be at least 8 characters.';
  }

  return errors;
}

export function validateRegisterForm(values: RegisterPayload): ValidationErrors {
  const errors: ValidationErrors = {};

  if (!values.displayName.trim()) {
    errors.displayName = 'Display name is required.';
  } else if (values.displayName.trim().length < 2) {
    errors.displayName = 'Enter at least 2 characters.';
  }

  const emailErr = validateEmail(values.email);
  if (emailErr) errors.email = emailErr;

  const passwordErr = validatePasswordStrength(values.password);
  if (passwordErr) errors.password = passwordErr;

  if (!values.confirmPassword) {
    errors.confirmPassword = 'Confirm your password.';
  } else if (values.password !== values.confirmPassword) {
    errors.confirmPassword = 'Passwords do not match.';
  }

  if (values.role !== 'mentor' && values.role !== 'student') {
    errors.role = 'Select either Mentor or Student.';
  }

  return errors;
}

export function validateResetPasswordForm(
  password: string,
  confirmPassword: string
): ValidationErrors {
  const errors: ValidationErrors = {};
  const passwordErr = validatePasswordStrength(password);
  if (passwordErr) errors.password = passwordErr;

  if (!confirmPassword) {
    errors.confirmPassword = 'Confirm your new password.';
  } else if (password !== confirmPassword) {
    errors.confirmPassword = 'Passwords do not match.';
  }

  return errors;
}

export function validateScheduleSessionForm(values: CreateSessionInput): ValidationErrors {
  const errors: ValidationErrors = {};

  if (!values.title.trim()) {
    errors.title = 'Session title is required.';
  }

  if (!values.studentId.trim()) {
    errors.studentId = 'Select an existing student.';
  }

  if (!values.scheduledStart) {
    errors.scheduledStart = 'Select a start date and time.';
  }

  if (!values.scheduledEnd) {
    errors.scheduledEnd = 'Select an end date and time.';
  }

  if (values.scheduledStart && values.scheduledEnd) {
    const startMs = new Date(values.scheduledStart).getTime();
    const endMs = new Date(values.scheduledEnd).getTime();
    if (Number.isNaN(startMs) || Number.isNaN(endMs)) {
      errors.scheduledStart = 'Enter valid start and end timestamps.';
    } else if (endMs <= startMs) {
      errors.scheduledEnd = 'End time must be after start time.';
    }
  }

  return errors;
}

export function validateSessionScheduleFormFields(
  values: SessionScheduleFormValues
): ValidationErrors {
  const errors: ValidationErrors = {};

  if (!values.title.trim()) {
    errors.title = 'Session title is required.';
  } else if (values.title.trim().length < 3) {
    errors.title = 'Session title must be at least 3 characters.';
  }

  if (!values.studentId.trim()) {
    errors.studentId = 'Select an existing student.';
  }

  if (!values.date) {
    errors.date = 'Select a session date.';
  }

  if (!values.startTime) {
    errors.startTime = 'Select a start time.';
  }

  if (!values.endTime) {
    errors.endTime = 'Select an end time.';
  }

  if (values.date && values.startTime && values.endTime) {
    const startMs = new Date(`${values.date}T${values.startTime}:00`).getTime();
    const endMs = new Date(`${values.date}T${values.endTime}:00`).getTime();

    if (Number.isNaN(startMs) || Number.isNaN(endMs)) {
      errors.date = 'Enter a valid date and time range.';
    } else if (endMs <= startMs) {
      errors.endTime = 'End time must be after start time.';
    }
  }

  return errors;
}

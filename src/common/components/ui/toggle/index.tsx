import type { ChangeEvent } from 'react';

import styles from './toggle.module.css';

interface ToggleProps {
  isSwitched: boolean;
  onSwitch: (e: ChangeEvent<HTMLInputElement>) => void;
  disabled?: boolean;
  label?: string;
}

export const Toggle = ({
  isSwitched,
  onSwitch,
  disabled,
  label,
}: ToggleProps) => {
  return (
    <label className={styles.wrapper}>
      <input
        role="switch"
        aria-label={label}
        type="checkbox"
        className={styles.checkbox}
        checked={isSwitched}
        onChange={onSwitch}
        disabled={disabled}
      />
    </label>
  );
};

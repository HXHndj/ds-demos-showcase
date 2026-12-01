import { useId } from 'react';
import styles from './select.module.css';

export interface SelectOption {
  value: string;
  /** 给用户看的文案 */
  label: string;
  disabled?: boolean;
}

export interface SelectProps {
  /** 当前值 */
  value: string;
  /**
   * 选项。**接受 readonly 数组**：调用方常用 `as const` 把取值钉成字面量类型，
   * 好让选中的值直接符合接口契约里的枚举；控件本身不修改这个数组，没有理由要求可写。
   */
  options: readonly SelectOption[];
  onChange: (value: string) => void;
  disabled?: boolean;
  /** 可访问名。没有可见 `<label>` 时必填，否则读屏软件只会念「组合框」。 */
  ariaLabel?: string;
  id?: string;
  /** 校验失败时的错误文案。 */
  error?: string;
  /** 没有选中值时显示的占位项。 */
  placeholder?: string;
}

/**
 * 下拉选择（纸白实底 + 暖灰细边 + 青绿焦点环）。
 */
export function Select({
  value,
  options,
  onChange,
  disabled,
  ariaLabel,
  id,
  error,
  placeholder,
}: SelectProps) {
  const errorId = useId();
  const isPlaceholder = placeholder !== undefined && value === '';

  return (
    <div className={styles.root}>
      <select
        id={id}
        value={value}
        disabled={disabled}
        aria-label={ariaLabel}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        data-placeholder={isPlaceholder ? 'true' : undefined}
        onChange={(event) => onChange(event.target.value)}
        className={styles.select}
      >
        {placeholder !== undefined && (
          <option value="" disabled>
            {placeholder}
          </option>
        )}
        {options.map((option) => (
          <option key={option.value} value={option.value} disabled={option.disabled}>
            {option.label}
          </option>
        ))}
      </select>
      {error ? (
        <span id={errorId} className={styles.error} role="alert">
          {error}
        </span>
      ) : null}
    </div>
  );
}

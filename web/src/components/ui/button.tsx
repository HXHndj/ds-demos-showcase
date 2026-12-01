import type { AnchorHTMLAttributes, ButtonHTMLAttributes, MouseEvent, ReactNode } from 'react';
import styles from './button.module.css';

export interface ButtonBaseProps {
  active?: boolean | null | undefined;
  danger?: boolean | null | undefined;
  delayed?: boolean | null | undefined;
  loader?: boolean | null | undefined;
  primary?: boolean | null | undefined;
  success?: boolean | null | undefined;
  error?: boolean | null | undefined;
  secondary?: boolean | null | undefined;
  ghost?: boolean | null | undefined;
  transparent?: boolean | null | undefined;
  short?: boolean | null | undefined;
  /** @deprecated Use inline instead */
  text?: boolean | null | undefined;
  inline?: boolean | null | undefined;
  dropdown?: boolean | null | undefined;
  disabled?: boolean | undefined;
  size?: 'sm' | 'md' | 'lg';
  block?: boolean;
  children?: ReactNode;
}

export interface ButtonButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>, ButtonBaseProps {
  href?: undefined;
}

export interface ButtonLinkProps extends AnchorHTMLAttributes<HTMLAnchorElement>, ButtonBaseProps {
  autoFocus?: never;
  href: string;
  onConditionalClick?: ((isPlainLeft: boolean, e: MouseEvent<HTMLAnchorElement>) => void) | null;
  onPlainLeftClick?: ((e: MouseEvent<HTMLAnchorElement>) => void) | null;
  activeClassName?: string | null;
}

export type ButtonProps = ButtonButtonProps | ButtonLinkProps;

function buildClassName({
  primary,
  danger,
  active,
  ghost,
  inline,
  text,
  transparent,
  short,
  size,
  block,
  disabled,
  loader,
  className,
}: ButtonBaseProps & { className?: string }) {
  const isInline = Boolean(inline || text || transparent);
  return [
    styles.button,
    primary ? styles.primary : '',
    danger ? styles.danger : '',
    active ? styles.active : '',
    ghost ? styles.ghost : '',
    isInline ? styles.inline : '',
    size === 'sm' || short ? styles.sm : '',
    size === 'lg' ? styles.lg : '',
    block ? styles.block : '',
    disabled ? styles.disabled : '',
    loader ? styles.loading : '',
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ');
}

/**
 * 按钮控件。
 * 默认使用浅米/纸白实底，主要操作为墨黑胶囊，危险操作为朱砂红，焦点环使用青绿指示色。
 */
export function Button(props: ButtonProps) {
  const {
    active,
    danger,
    delayed: _delayed,
    loader,
    primary,
    success: _success,
    error: _error,
    secondary: _secondary,
    ghost,
    transparent,
    short,
    text,
    inline,
    dropdown: _dropdown,
    disabled,
    size,
    block,
    className,
    children,
    ...rest
  } = props;

  // 忽略仅用于兼容旧 Ring UI API 的视觉标记，避免透传到原生 DOM 触发 React 警告。
  void _delayed;
  void _success;
  void _error;
  void _secondary;
  void _dropdown;

  const classes = buildClassName({
    primary,
    danger,
    active,
    ghost,
    inline,
    text,
    transparent,
    short,
    size,
    block,
    disabled,
    loader,
    className,
  });

  const content = (
    <>
      {loader ? <span className={styles.spinner} aria-hidden="true" /> : null}
      {children}
    </>
  );

  if ('href' in props && props.href !== undefined) {
    const {
      href,
      onClick,
      onConditionalClick: _onConditionalClick,
      onPlainLeftClick: _onPlainLeftClick,
      activeClassName: _activeClassName,
      ...anchorRest
    } = rest as ButtonLinkProps;
    void _onConditionalClick;
    void _onPlainLeftClick;
    void _activeClassName;

    return (
      <a
        {...anchorRest}
        href={disabled ? undefined : href}
        aria-disabled={disabled || undefined}
        aria-busy={loader || undefined}
        className={classes}
        onClick={(event) => {
          if (disabled || loader) {
            event.preventDefault();
            return;
          }
          onClick?.(event);
        }}
      >
        {content}
      </a>
    );
  }

  const { type = 'button', ...buttonRest } = rest as ButtonButtonProps;

  return (
    <button
      {...buttonRest}
      type={type}
      disabled={Boolean(disabled || loader)}
      aria-busy={loader || undefined}
      className={classes}
    >
      {content}
    </button>
  );
}

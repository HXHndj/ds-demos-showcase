import { useId, useRef, useState, type ChangeEvent, type DragEvent, type Ref } from 'react';
import styles from './file-input.module.css';

export interface FileInputProps {
  /** 选中文件的提示文案。用「选择一个 zip 包」这样的具体说法，不要写「上传文件」。 */
  label?: string;
  /** 允许的文件类型，直接透传给原生 `accept`（如 `.zip,application/zip`）。 */
  accept?: string;
  /** 选中后的文件；受控由调用方持有，便于提交时直接拿。 */
  file?: File | null;
  /** 选择变化回调。清空时给 `null`。 */
  onFileChange: (file: File | null) => void;
  disabled?: boolean;
  /** 校验失败时的错误文案。 */
  error?: string;
  /** 允许的大小上限（字节）。超过时不触发回调，只调用 `onReject`。 */
  maxBytes?: number;
  /** 被拒时调用，参数是给用户看的中文原因。 */
  onReject?: (reason: string) => void;
  ref?: Ref<HTMLInputElement>;
}

function humanSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${Math.round(bytes / (1024 * 1024))} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} 字节`;
}

function assignRef<T>(ref: Ref<T> | undefined, value: T | null) {
  if (typeof ref === 'function') ref(value);
  else if (ref && typeof ref === 'object') {
    (ref as { current: T | null }).current = value;
  }
}

function UploadIcon() {
  return (
    <svg
      className={styles.paperIcon}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 16V4m0 0-4.5 4.5M12 4l4.5 4.5" />
      <path d="M4 16.5v2A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5v-2" />
    </svg>
  );
}

function FilePageIcon() {
  return (
    <svg
      className={styles.fileIcon}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M7 3h7l5 5v12a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z" />
      <path d="M14 3v5h5" />
    </svg>
  );
}

function AlertIcon() {
  return (
    <svg
      className={styles.errorIcon}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M12 8v5m0 3.2v.3" />
    </svg>
  );
}

/**
 * 文件选择（磨砂 PP「开口夹」拖放区 + 选中后档案文件行）。
 */
export function FileInput({
  label = '选择文件',
  accept,
  file,
  onFileChange,
  disabled,
  error,
  maxBytes,
  onReject,
  ref,
}: FileInputProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const errorId = useId();

  const validateAndEmit = (picked: File | null) => {
    if (picked && maxBytes !== undefined && picked.size > maxBytes) {
      onReject?.(`文件 ${humanSize(picked.size)}，超过上限 ${humanSize(maxBytes)}`);
      // 清掉原生控件的选择，否则再次选同一个文件不会触发 change
      if (inputRef.current) inputRef.current.value = '';
      onFileChange(null);
      return;
    }
    onFileChange(picked);
  };

  const onChange = (event: ChangeEvent<HTMLInputElement>) => {
    validateAndEmit(event.target.files?.[0] ?? null);
  };

  const onDragOver = (event: DragEvent<HTMLElement>) => {
    event.preventDefault();
    if (!disabled && !dragOver) setDragOver(true);
  };

  const onDragLeave = (event: DragEvent<HTMLElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node)) {
      setDragOver(false);
    }
  };

  const onDrop = (event: DragEvent<HTMLElement>) => {
    event.preventDefault();
    setDragOver(false);
    if (disabled) return;
    validateAndEmit(event.dataTransfer.files?.[0] ?? null);
  };

  const clearSelection = () => {
    if (inputRef.current) inputRef.current.value = '';
    onFileChange(null);
  };

  const nativeControl = (
    <input
      ref={(node) => {
        inputRef.current = node;
        assignRef(ref, node);
      }}
      type="file"
      // 可访问名必须挂在这一个元素上：说明文案是兄弟节点里的文字，
      // 读屏软件和端到端测试都关联不到原生控件本身。
      aria-label={label}
      aria-invalid={error ? true : undefined}
      aria-describedby={error ? errorId : undefined}
      accept={accept}
      disabled={disabled}
      onChange={onChange}
      className={file ? styles.srInput : styles.nativeInput}
    />
  );

  return (
    <div className={styles.root}>
      {file ? (
        <>
          {nativeControl}
          <div className={styles.fileCard} data-invalid={error ? 'true' : undefined}>
            <FilePageIcon />
            <div className={styles.fileBody}>
              <div className={styles.fileName}>{file.name}</div>
              <div className={styles.fileMeta}>
                <span>{humanSize(file.size)}</span>
                {' · '}
                <span className={error ? styles.fileStatusErr : styles.fileStatusOk}>
                  {error ? '校验未通过' : '已就绪'}
                </span>
              </div>
            </div>
            <div className={styles.fileActions}>
              <button
                type="button"
                className={styles.fileBtn}
                disabled={disabled}
                onClick={() => inputRef.current?.click()}
              >
                更换
              </button>
              <button
                type="button"
                className={styles.fileBtn}
                disabled={disabled}
                onClick={clearSelection}
              >
                移除
              </button>
            </div>
          </div>
        </>
      ) : (
        <label
          className={styles.dropzone}
          data-dragover={dragOver ? 'true' : undefined}
          data-disabled={disabled ? 'true' : undefined}
          data-invalid={error ? 'true' : undefined}
          onDragOver={onDragOver}
          onDragLeave={onDragLeave}
          onDrop={onDrop}
        >
          {nativeControl}
          <span className={styles.tab}>{accept ? `FILE · ${accept}` : 'FILE · UPLOAD'}</span>
          <span className={styles.back}>
            <span className={styles.mouth} />
            <span className={styles.paper}>
              <UploadIcon />
              <strong className={styles.paperTitle}>{label}</strong>
              <span className={styles.paperHint}>
                把作品文件拖到这里，或点击浏览
                {maxBytes !== undefined ? `（上限 ${humanSize(maxBytes)}）` : ''}
              </span>
            </span>
            <span className={styles.lip} />
          </span>
        </label>
      )}
      {error ? (
        <span id={errorId} className={styles.error} role="alert">
          <AlertIcon />
          <span>{error}</span>
        </span>
      ) : null}
    </div>
  );
}

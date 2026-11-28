import type { ComponentProps } from "react";
import "./Checkbox.css";

export type CheckboxProps = Omit<ComponentProps<"input">, "type">;

export function Checkbox({ className, ...props }: CheckboxProps) {
  return <input {...props} type="checkbox" className={className ? `checkbox ${className}` : "checkbox"} />;
}

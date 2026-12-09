import { X } from "lucide-react";
import { Button } from "./button";
import { Input } from "./input";

interface SearchInputProps {
  id: string;
  value: string;
  placeholder?: string;
  /** Show the clear button while text is typed or a search is applied. */
  clearable: boolean;
  onChange: (value: string) => void;
  onClear: () => void;
}

export const SearchInput = ({
  id,
  value,
  placeholder,
  clearable,
  onChange,
  onClear,
}: SearchInputProps) => (
  <div className="relative w-64">
    <Input
      id={id}
      value={value}
      placeholder={placeholder}
      onChange={(event) => onChange(event.target.value)}
      className="pr-8"
    />
    {clearable ? (
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        aria-label="Clear search"
        onClick={onClear}
        className="absolute top-1/2 right-1 -translate-y-1/2 text-muted-foreground"
      >
        <X />
      </Button>
    ) : null}
  </div>
);
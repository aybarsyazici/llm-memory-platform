import { useState } from 'react';
import { Text, Input, Textarea, useOutsideClick } from '@chakra-ui/react';
import { useRef } from 'react';

interface EditableTextProps {
  value: string;
  onChange: (newValue: string) => void;
  isTextarea?: boolean;
}

const EditableText = ({ value, onChange, isTextarea = false }: EditableTextProps) => {
  const [isEditing, setIsEditing] = useState(false);
  const [currentValue, setCurrentValue] = useState(value);
  const ref = useRef<HTMLDivElement>(null);

  useOutsideClick({
    ref: ref,
    handler: () => {
      if (isEditing) {
        setIsEditing(false);
        onChange(currentValue);
      }
    },
  });

  if (isEditing) {
    return (
      <div ref={ref}>
        {isTextarea ? (
          <Textarea
            value={currentValue}
            onChange={(e) => setCurrentValue(e.target.value)}
            autoFocus
          />
        ) : (
          <Input
            value={currentValue}
            onChange={(e) => setCurrentValue(e.target.value)}
            autoFocus
          />
        )}
      </div>
    );
  }

  return (
    <Text onClick={() => setIsEditing(true)} cursor="pointer" _hover={{ bg: 'gray.100' }}>
      {value || (isTextarea ? 'Click to add description' : 'Click to add title')}
    </Text>
  );
};

export default EditableText;

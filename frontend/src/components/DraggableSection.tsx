import { useRef, useEffect, useState, FC } from 'react';
import { Box, Heading, VStack, IconButton } from '@chakra-ui/react';
import { CloseIcon } from '@chakra-ui/icons';
import EditableText from './EditableText';
import { draggable, dropTargetForElements } from '@atlaskit/pragmatic-drag-and-drop/element/adapter';
import { combine } from '@atlaskit/pragmatic-drag-and-drop/combine';
import { css } from '@emotion/react';
import { DraggableSubsection } from './DraggableSubsection';

interface DraggableSectionProps {
  section: any;
  index: number;
  onSectionChange: (sectionIndex: number, field: string, value: string) => void;
  onSubsectionChange: (sectionIndex: number, subIndex: number, field: string, value: string) => void;
  onDeleteSection: (sectionIndex: number) => void;
  onDeleteSubsection: (sectionIndex: number, subIndex: number) => void;
}

const draggingStyles = css({ opacity: 0.4 });

export const DraggableSection: FC<DraggableSectionProps> = ({ section, index, onSectionChange, onSubsectionChange, onDeleteSection, onDeleteSubsection }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    return combine(
      draggable({
        element: el,
        getInitialData: () => ({ type: 'section', index, section }),
        onDragStart: () => setIsDragging(true),
        onDrop: () => setIsDragging(false),
      }),
      dropTargetForElements({
        element: el,
        getData: () => ({ type: 'section-drop-target', sectionIndex: index }),
      })
    );
  }, [index, section]);

  return (
    <Box
      ref={ref}
      p={4}
      borderWidth="1px"
      borderRadius="md"
      bg="white"
      shadow="sm"
      css={isDragging ? draggingStyles : undefined}
    >
      <Heading size="md" mb={2} display="flex" justifyContent="space-between" alignItems="center">
        <EditableText value={section.title} onChange={(val) => onSectionChange(index, 'title', val)} />
        <IconButton aria-label="Delete section" icon={<CloseIcon />} size="sm" onClick={() => onDeleteSection(index)} />
      </Heading>
      <EditableText value={section.description} onChange={(val) => onSectionChange(index, 'description', val)} isTextarea/>

      <VStack align="stretch" mt={4} spacing={0} pl={5} borderLeft="2px" borderColor="gray.200">
        {section.subsections.map((subsection: any, subIndex: number) => (
          <DraggableSubsection
            key={subsection.title + subIndex}
            subsection={subsection}
            sectionIndex={index}
            subIndex={subIndex}
            onSubsectionChange={onSubsectionChange}
            onDeleteSubsection={onDeleteSubsection}
          />
        ))}
      </VStack>
    </Box>
  );
};

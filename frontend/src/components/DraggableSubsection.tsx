import { useRef, useEffect, useState, FC } from 'react';
import { Box, Heading, IconButton, HStack, Tag, TagLeftIcon, TagLabel } from '@chakra-ui/react';
import { CloseIcon, ViewIcon, ChatIcon, InfoIcon } from '@chakra-ui/icons';
import EditableText from './EditableText';
import { draggable, dropTargetForElements } from '@atlaskit/pragmatic-drag-and-drop/element/adapter';
import { combine } from '@atlaskit/pragmatic-drag-and-drop/combine';
import { css } from '@emotion/react';

interface DraggableSubsectionProps {
  subsection: any;
  sectionIndex: number;
  subIndex: number;
  onSubsectionChange: (sectionIndex: number, subIndex: number, field: string, value: string) => void;
  onDeleteSubsection: (sectionIndex: number, subIndex: number) => void;
}

const draggingStyles = css({ opacity: 0.4 });
const dropIndicatorStyles = css({
  borderTop: '2px solid skyblue',
  marginBottom: '-2px', // Offset the border thickness
});

const getModalityProps = (modality: string) => {
  const mod = modality ? modality.toLowerCase() : 'text';
  switch (mod) {
    case 'video':
      return { icon: ViewIcon, colorScheme: 'purple', label: 'Video' };
    case 'interactive':
      return { icon: ChatIcon, colorScheme: 'teal', label: 'Interactive' };
    case 'text':
    case 'reading':
      return { icon: InfoIcon, colorScheme: 'blue', label: 'Reading' };
    default:
      return { icon: InfoIcon, colorScheme: 'gray', label: mod };
  }
};

export const DraggableSubsection: FC<DraggableSubsectionProps> = ({ subsection, sectionIndex, subIndex, onSubsectionChange, onDeleteSubsection }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isDraggedOver, setIsDraggedOver] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    return combine(
      draggable({
        element: el,
        getInitialData: () => ({ type: 'subsection', sectionIndex, subIndex, subsection }),
        onDragStart: () => setIsDragging(true),
        onDrop: () => setIsDragging(false),
      }),
      dropTargetForElements({
        element: el,
        getData: () => ({ type: 'subsection-drop-target', sectionIndex, subIndex }),
        onDragEnter: () => setIsDraggedOver(true),
        onDragLeave: () => setIsDraggedOver(false),
        onDrop: () => setIsDraggedOver(false),
      })
    );
  }, [sectionIndex, subIndex, subsection]);

  const modalityProps = getModalityProps(subsection.modality);

  return (
    <Box ref={ref} css={isDraggedOver ? dropIndicatorStyles : undefined}>
      <Box p={2} borderRadius="md" _hover={{ bg: "gray.50" }} css={isDragging ? draggingStyles : undefined}>
        <Heading size="sm" display="flex" justifyContent="space-between" alignItems="center">
          <EditableText value={subsection.title} onChange={(val) => onSubsectionChange(sectionIndex, subIndex, 'title', val)} />
          <IconButton aria-label="Delete subsection" icon={<CloseIcon />} size="xs" onClick={() => onDeleteSubsection(sectionIndex, subIndex)} />
        </Heading>
        <EditableText value={subsection.description} onChange={(val) => onSubsectionChange(sectionIndex, subIndex, 'description', val)} isTextarea/>
        <HStack spacing={2} mt={2}>
          <Tag size="sm" colorScheme={modalityProps.colorScheme} variant="subtle">
            <TagLeftIcon as={modalityProps.icon} />
            <TagLabel>{modalityProps.label}</TagLabel>
          </Tag>
          {subsection.estimated_time_min && (
            <Tag size="sm" colorScheme='gray'><TagLabel>{subsection.estimated_time_min} min</TagLabel></Tag>
          )}
        </HStack>
      </Box>
    </Box>
  );
};

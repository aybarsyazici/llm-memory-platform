import { useEffect, FC } from 'react';
import { Box, Heading, VStack } from '@chakra-ui/react';
import { monitorForElements } from '@atlaskit/pragmatic-drag-and-drop/element/adapter';
import EditableText from './EditableText';
import { DraggableSection } from './DraggableSection';

interface CurriculumViewerProps {
  curriculum: any;
  onCurriculumChange: (newCurriculum: any, summary: string) => void;
}

const CurriculumViewer: FC<CurriculumViewerProps> = ({ curriculum, onCurriculumChange }) => {

  const handleSubsectionMove = (sourceSectionIndex: number, sourceSubIndex: number, destSectionIndex: number, destSubIndex: number) => {
    const newSections = JSON.parse(JSON.stringify(curriculum.sections)); // Deep copy to avoid mutation issues
    const [movedSubsection] = newSections[sourceSectionIndex].subsections.splice(sourceSubIndex, 1);

    // If destSubIndex is -1, it means drop at the end of the section
    const finalDestSubIndex = destSubIndex === -1 ? newSections[destSectionIndex].subsections.length : destSubIndex;

    newSections[destSectionIndex].subsections.splice(finalDestSubIndex, 0, movedSubsection);

    onCurriculumChange({ ...curriculum, sections: newSections }, `Moved subsection '${movedSubsection.title}'`);
  };

  useEffect(() => {
    return monitorForElements({
      onDrop({ source, location }) {
        const destination = location.current.dropTargets[0];
        if (!destination) {
          return; // Dropped outside of any valid target
        }

        const sourceType = source.data.type as string;

        // --- Case 1: Reordering a top-level SECTION ---
        if (sourceType === 'section') {
            const startIndex = source.data.index as number;

            // Sections can only be dropped on other sections, so the destination target type is predictable
            const destIndex = destination.data.index as number;

            if (startIndex === destIndex) return;

            const sections = Array.from(curriculum.sections);
            const [reorderedItem] = sections.splice(startIndex, 1);
            sections.splice(destIndex, 0, reorderedItem);
            const updatedSections = sections.map((sec, index) => ({ ...sec, order: index }));
            onCurriculumChange({ ...curriculum, sections: updatedSections }, `Reordered section '${(reorderedItem as any).title}'`);
            return;
        }

        // --- Case 2: Reordering a SUBSECTION ---
        if (sourceType === 'subsection') {
            const { sectionIndex: sourceSectionIndex, subIndex: sourceSubIndex } = source.data;
            const { type: destType, sectionIndex: destSectionIndex, subIndex: destSubIndex } = destination.data;

            // Dropped on another subsection
            if (destType === 'subsection-drop-target') {
                handleSubsectionMove(sourceSectionIndex, sourceSubIndex, destSectionIndex, destSubIndex);
            }
            // Dropped on the main section area (not on a specific subsection)
            if (destType === 'section-drop-target') {
                handleSubsectionMove(sourceSectionIndex, sourceSubIndex, destSectionIndex, -1); // -1 indicates end of list
            }
        }
      },
    });
  }, [curriculum, onCurriculumChange]); // Dependency array is crucial

  const handleSectionChange = (sectionIndex: number, field: string, value: string) => {
    const newSections = [...curriculum.sections];
    newSections[sectionIndex] = { ...newSections[sectionIndex], [field]: value };
    onCurriculumChange({ ...curriculum, sections: newSections }, `Edited section '${newSections[sectionIndex].title}'`);
  };

  const handleSubsectionChange = (sectionIndex: number, subIndex: number, field: string, value: string) => {
    const newSections = [...curriculum.sections];
    const newSubsections = [...newSections[sectionIndex].subsections];
    newSubsections[subIndex] = { ...newSubsections[subIndex], [field]: value };
    newSections[sectionIndex].subsections = newSubsections;
    onCurriculumChange({ ...curriculum, sections: newSections }, `Edited subsection '${newSubsections[subIndex].title}'`);
  };

  const deleteSection = (sectionIndex: number) => {
    const deletedSection = curriculum.sections[sectionIndex];
    const newSections = curriculum.sections.filter((_: any, index: number) => index !== sectionIndex);
    onCurriculumChange({ ...curriculum, sections: newSections }, `Deleted section '${deletedSection.title}'`);
  };

  const deleteSubsection = (sectionIndex: number, subIndex: number) => {
    const deletedSubsection = curriculum.sections[sectionIndex].subsections[subIndex];
    const newSections = [...curriculum.sections];
    newSections[sectionIndex].subsections = newSections[sectionIndex].subsections.filter((_:any, index:number) => index !== subIndex);
    onCurriculumChange({ ...curriculum, sections: newSections }, `Deleted subsection '${deletedSubsection.title}'`);
  };

  return (
    <VStack align="stretch" spacing={4}>
      <EditableText value={curriculum.title} onChange={(val) => onCurriculumChange({...curriculum, title: val}, 'Edited curriculum title')} />
      <EditableText value={curriculum.description} onChange={(val) => onCurriculumChange({...curriculum, description: val}, 'Edited curriculum description')} isTextarea />
      <Box mt={5}>
        {curriculum.sections.map((section: any, index: number) => (
          <DraggableSection
            key={section.title + index}
            section={section}
            index={index}
            onSectionChange={handleSectionChange}
            onSubsectionChange={handleSubsectionChange}
            onDeleteSection={deleteSection}
            onDeleteSubsection={deleteSubsection}
          />
        ))}
      </Box>
    </VStack>
  );
};

export default CurriculumViewer;

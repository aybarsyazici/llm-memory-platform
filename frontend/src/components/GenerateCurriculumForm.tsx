import { useState } from 'react';
import { Box, Button, FormControl, FormLabel, Input, Text, Textarea, VStack } from '@chakra-ui/react';

interface GenerateCurriculumFormProps {
  onGenerate: (topic: string, details: string) => void;
  isLoading: boolean;
}

const GenerateCurriculumForm = ({ onGenerate, isLoading }: GenerateCurriculumFormProps) => {
  const [topic, setTopic] = useState('');
  const [details, setDetails] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (topic.trim()) {
      onGenerate(topic, details);
    }
  };

  return (
    <Box p={5} shadow="md" borderWidth="1px" borderRadius="md" as="form" onSubmit={handleSubmit}>
      <VStack spacing={4}>
        <Text fontSize="xl" fontWeight="bold">Create a New Learning Curriculum</Text>
        <FormControl isRequired>
          <FormLabel>Topic</FormLabel>
          <Input
            placeholder="e.g., Kubernetes, Advanced React, etc."
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
          />
        </FormControl>
        <FormControl>
          <FormLabel>Additional Details (Optional)</FormLabel>
          <Textarea
            placeholder="e.g., I'm a beginner, focus on hands-on projects, I have 5 hours per week."
            value={details}
            onChange={(e) => setDetails(e.target.value)}
          />
        </FormControl>
        <Button type="submit" colorScheme="blue" isLoading={isLoading} width="full">
          Generate Curriculum
        </Button>
      </VStack>
    </Box>
  );
};

export default GenerateCurriculumForm;

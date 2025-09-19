import {
    Modal, ModalOverlay, ModalContent, ModalHeader, ModalFooter, ModalBody, ModalCloseButton,
    Button, useDisclosure, VStack, Box, Text, IconButton, Spinner, useToast, Input,
  } from '@chakra-ui/react';
  import { EditIcon, DeleteIcon, CheckIcon, CloseIcon } from '@chakra-ui/icons';
  import { useCallback, useEffect, useState } from 'react';
  import axios from 'axios';

  interface MemoryItem {
    id: string;
    text: string;
  }

  interface MemoryManagerProps {
    userId: string;
  }

  const API_URL = 'http://localhost:8000';

  export const MemoryManager = ({ userId }: MemoryManagerProps) => {
    const { isOpen, onOpen, onClose } = useDisclosure();
    const [memories, setMemories] = useState<MemoryItem[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [editText, setEditText] = useState('');
    const toast = useToast();

    const fetchMemories = useCallback(async () => {
        setIsLoading(true);
        try {
          const response = await axios.get<MemoryItem[]>(`${API_URL}/memory/${userId}`);
          setMemories(response.data);
        } catch (error) {
          toast({ title: "Failed to load memories." + error, status: "error", isClosable: true });
        } finally {
          setIsLoading(false);
        }
      }, [userId, toast]); // Dependencies of the callback

    useEffect(() => {
      if (isOpen) {
        fetchMemories();
      }
    }, [fetchMemories, isOpen]);

    const handleDelete = async (memoryId: string) => {
      try {
        // Encode the ID to handle special characters in the URL
        await axios.delete(`${API_URL}/memory/${userId}/${encodeURIComponent(memoryId)}`);
        toast({ title: "Memory deleted.", status: "success", duration: 2000 });
        fetchMemories(); // Refresh the list
      } catch (error) {
        toast({ title: "Failed to delete memory. " + error, status: "error" });
      }
    };

    const handleEditSave = async (memoryId: string) => {
      try {
        await axios.put(`${API_URL}/memory/${userId}/${encodeURIComponent(memoryId)}`, { new_text: editText });
        toast({ title: "Memory updated.", status: "success", duration: 2000 });
        setEditingId(null);
        fetchMemories();
      } catch (error) {
         toast({ title: "Failed to update memory." + error, status: "error" });
      }
    };

    return (
      <>
        <Button onClick={onOpen} variant="ghost" colorScheme="gray">Manage Memory</Button>
        <Modal isOpen={isOpen} onClose={onClose} size="xl" scrollBehavior="inside">
          <ModalOverlay />
          <ModalContent>
            <ModalHeader>Your Learning Memory</ModalHeader>
            <ModalCloseButton />
            <ModalBody>
              {isLoading ? (
                <Box textAlign="center" p={10}><Spinner /></Box>
              ) : (
                <VStack align="stretch" spacing={3}>
                  <Text fontSize="sm" color="gray.600">
                    Here are the {memories.length} most recent memories the AI has about you. You can edit or delete them to fine-tune your profile.
                  </Text>
                  {memories.map((mem) => (
                    <Box key={mem.id} p={3} borderWidth="1px" borderRadius="md" display="flex" alignItems="center" justifyContent="space-between">
                      {editingId === mem.id ? (
                        <Input value={editText} onChange={(e) => setEditText(e.target.value)} />
                      ) : (
                        <Text flex="1">{mem.text}</Text>
                      )}
                      <Box>
                        {editingId === mem.id ? (
                          <>
                            <IconButton aria-label="Save" icon={<CheckIcon />} colorScheme="green" size="sm" onClick={() => handleEditSave(mem.id)} />
                            <IconButton aria-label="Cancel" icon={<CloseIcon />} size="sm" ml={2} onClick={() => setEditingId(null)} />
                          </>
                        ) : (
                          <>
                            <IconButton aria-label="Edit" icon={<EditIcon />} size="sm" onClick={() => { setEditingId(mem.id); setEditText(mem.text); }} />
                            <IconButton aria-label="Delete" icon={<DeleteIcon />} colorScheme="red" size="sm" ml={2} onClick={() => handleDelete(mem.id)} />
                          </>
                        )}
                      </Box>
                    </Box>
                  ))}
                </VStack>
              )}
            </ModalBody>
            <ModalFooter>
              <Button colorScheme="blue" mr={3} onClick={onClose}>Close</Button>
            </ModalFooter>
          </ModalContent>
        </Modal>
      </>
    );
  };

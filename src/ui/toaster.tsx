import { createToaster, Toast, Toaster } from '@chakra-ui/react';

export const toaster = createToaster({ placement: 'top', pauseOnPageIdle: true, duration: 3500 });

export function AppToaster() {
  return (
    <Toaster toaster={toaster}>
      {(toast) => (
        <Toast.Root bg="fg" color="bg" borderRadius="xl" boxShadow="lg" w="auto" minW="0" mx="auto" px="5" py="3">
          <Toast.Title fontSize="md" fontWeight="medium">{toast.title}</Toast.Title>
        </Toast.Root>
      )}
    </Toaster>
  );
}
